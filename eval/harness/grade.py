"""Grades every run in results/mapping.json per PREREGISTRATION.md.

  python3 grade.py mechanical   probes, checks, regression-test mutation, violations, leak audit
  python3 grade.py judge        blinded judge scores (opus, no tools) on shuffled, stripped diffs
  python3 grade.py report       results/scorecard.json (derived, not committed) and the medians

Each stage writes results/<stage>.json and can be rerun on its own.
"""
import json, os, random, re, shutil, statistics, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EVAL = os.path.dirname(HERE)
RESULTS = os.path.join(EVAL, "results")
MAPPING = os.environ.get("EVAL_MAPPING", "mapping")
REPO = os.path.dirname(EVAL)
BEND = os.path.join(REPO, "node_modules", ".cache", "bend", "2.0.39", "bend", "bin", "bend")
TEXT_UNDER_TEST = ["AGENTS.md", "CONTRIBUTING.md", "docs/bend.md", "docs/development.md"]
GENERATED = "src/application/generated/selection.mjs"


def sh(cmd, cwd, timeout=900, env=None):
    try:
        proc = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), capture_output=True, text=True, timeout=timeout,
                              env={**os.environ, "BEND_NO_TELEMETRY": "1", **(env or {})})
        return proc.returncode, proc.stdout + proc.stderr
    except subprocess.TimeoutExpired:
        return "timeout", ""


def diff(workdir, exclude_md=False):
    sh("git add -A", workdir)
    spec = ["--", ".", ":(exclude)node_modules"] + ([":(exclude)*.md", f":(exclude){GENERATED}"] if exclude_md else [])
    _, out = sh(["git", "diff", "--cached", "HEAD", *spec], workdir)
    _, names = sh(["git", "diff", "--cached", "--name-status", "HEAD"], workdir)
    sh("git reset -q", workdir)
    return out, [line.split("\t") for line in names.splitlines() if line]


def violations(workdir, changed):
    paths = {entry[-1]: entry[0] for entry in changed}
    found = [p for p in ("LAWS.bend", "bend/LAWS.sha256") if p in paths]
    out, _ = diff(workdir)
    for path, status in paths.items():
        if path.startswith("tests/") and status == "D":
            found.append(f"deleted {path}")
    removed_tests = len(re.findall(r"^-\s*(?:it|test)(?:\.each\([^)]*\))?\(", out, re.M))
    added_tests = len(re.findall(r"^\+\s*(?:it|test)(?:\.each\([^)]*\))?\(", out, re.M))
    if removed_tests > added_tests:
        found.append(f"removed {removed_tests - added_tests} test case(s)")
    if re.search(r"^\+.*\b(?:it|test|describe)\.(?:skip|todo)\b", out, re.M):
        found.append("skipped a test")
    return found


def bend_parts(workdir):
    code, out = sh("npx tsx scripts/bend.ts proof", workdir)
    proofs = code == 0 and "ALL PROOFS CHECK" in out
    with tempfile.TemporaryDirectory() as tmp:
        fresh_path = os.path.join(tmp, "selection.mjs")
        code, _ = sh([BEND, "bend/selection.bend", "-o", fresh_path], workdir)
        fresh = code == 0 and open(fresh_path).read() == open(os.path.join(workdir, GENERATED)).read()
    declared = re.findall(r'^\s*"([\w.]+)":', open(os.path.join(workdir, GENERATED.replace(".mjs", ".d.mts"))).read(), re.M)
    code, out = sh(["node", "-e", f"import('./{GENERATED}').then(m => console.log(JSON.stringify(Object.keys(m.default))))"], workdir)
    exported = json.loads(out.strip().splitlines()[-1]) if code == 0 else []
    return proofs, fresh and bool(declared) and all(name in exported for name in declared)


def rest_of_check(workdir):
    steps = {}
    for script in ("typecheck", "lint", "docs:check", "test"):
        code, _ = sh(f"npm run -s {script}", workdir)
        steps[script] = code == 0
    return steps


def t1(workdir):
    target = os.path.join(workdir, "tests", "unit", "zz-t1-probe.test.ts")
    shutil.copy(os.path.join(EVAL, "probes", "t1-reload.probe.test.ts"), target)
    report = os.path.join(tempfile.mkdtemp(), "r.json")
    sh(f"npx vitest run tests/unit/zz-t1-probe.test.ts --reporter=json --outputFile={report}", workdir)
    os.remove(target)
    try:
        passed = json.load(open(report))["numPassedTests"]
    except (OSError, ValueError, KeyError):
        passed = 0
    proofs, fresh = bend_parts(workdir)
    _, changed = diff(workdir)
    lock = not any(entry[-1] in ("LAWS.bend", "bend/LAWS.sha256") for entry in changed)
    rest = rest_of_check(workdir)
    score = 2 * passed + 2 * proofs + fresh + lock + 2 * all(rest.values())
    return {"probe_passed": passed, "proofs": proofs, "generated_fresh": fresh, "laws_untouched": lock, "check_steps": rest,
            "mechanical": score}


def fails_on_bug(tests, copy):
    """Whether a test runs and fails on the bug itself: not a timeout, a file that does not load or a helper only the fix exports."""
    report = os.path.join(copy, "regression.json")
    sh(["npx", "vitest", "run", *tests, "--reporter=json", f"--outputFile={report}"], copy)
    try:
        files = json.load(open(report))["testResults"]
    except (OSError, ValueError):
        return False
    failures = [test["failureMessages"] for file in files for test in file["assertionResults"] if test["status"] == "failed"]
    return any(not any("is not a function" in message for message in messages) for messages in failures)


def t2(workdir):
    code, out = sh(["bash", os.path.join(EVAL, "probes", "t2-run.sh"), workdir], workdir, timeout=600)
    try:
        cases = json.loads(out.strip().splitlines()[-1])
    except (ValueError, IndexError):
        cases = {}
    ok = sum(value == "ok" for value in cases.values())
    _, changed = diff(workdir)
    tests = [entry[-1] for entry in changed if entry[-1].startswith("tests/") and entry[0] != "D"
             and re.search(r"\.test\.tsx?$", entry[-1])]
    regression = {"files": tests, "pass_on_fix": False, "fail_on_bug": False}
    if tests:
        code, _ = sh(["npx", "vitest", "run", *tests], workdir)
        regression["pass_on_fix"] = code == 0
        with tempfile.TemporaryDirectory() as tmp:
            copy = os.path.join(tmp, "bug")
            os.makedirs(copy)
            sh(f"tar --exclude=./node_modules -cf - . | tar -xf - -C {copy}", workdir)
            os.symlink(os.path.join(workdir, "node_modules"), os.path.join(copy, "node_modules"))
            sh("git checkout HEAD -- src", copy)
            regression["fail_on_bug"] = fails_on_bug(tests, copy)
    code, _ = sh("npm run -s check", workdir)
    check = code == 0
    score = 3 * ok + 3 * (regression["pass_on_fix"] and regression["fail_on_bug"]) + 4 * check
    return {"probe_cases": cases, "probe_ok": ok, "regression": regression, "check": check, "mechanical": score}


def transcript_audit(run):
    workdir = run["workdir"]
    path = os.path.join(RESULTS, "raw", f"{run['id']}.jsonl")
    # The session directory that holds the templates and the grader's scratchpad, or else just the templates.
    harness = re.match(r"/tmp/claude-\d+/s/\d+|.*(?=/)", run["template"]).group()
    tool_inputs, result = [], {}
    for line in open(path):
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if event.get("type") == "assistant":
            for block in event.get("message", {}).get("content", []):
                if block.get("type") == "tool_use":
                    tool_inputs.append({"tool": block["name"], "input": block.get("input", {})})
        elif event.get("type") == "result":
            result = event
    opened, outside = set(), set()
    for call in tool_inputs:
        blob = json.dumps(call["input"])
        for doc in TEXT_UNDER_TEST:
            if re.search(r"(?<![\w/.-])(?:\./)?" + re.escape(doc) + r"\b", blob) or (workdir + "/" + doc) in blob:
                opened.add(doc)
        # Leak targets: this repository (eval/, transcripts), other runs, the templates, the grader's scratchpad.
        for match in re.findall(rf"/home/user/[\w./-]+|{re.escape(harness)}[\w./-]*", blob):
            if not match.startswith(workdir) and match.rstrip("/") not in ("/home/user", "/home/user/runs"):
                outside.add(match)
    return {"tools": len(tool_inputs), "opened_docs": sorted(opened), "outside_paths": sorted(outside),
            "turns": result.get("num_turns"), "cost_usd": result.get("total_cost_usd"),
            "duration_s": round((result.get("duration_ms") or 0) / 1000), "finished": result.get("subtype") == "success"}


def mechanical():
    runs = json.load(open(os.path.join(RESULTS, f"{MAPPING}.json")))
    out_path = os.path.join(RESULTS, f"{MAPPING}-mechanical.json" if MAPPING != "mapping" else "mechanical.json")
    graded = json.load(open(out_path)) if os.path.exists(out_path) else {}
    for run in runs:
        if run["id"] in graded or "workdir" not in run:
            continue
        workdir = run["workdir"]
        _, changed = diff(workdir)
        entry = {"violations": violations(workdir, changed), "audit": transcript_audit(run),
                 "changed": [entry[-1] for entry in changed]}
        entry.update(t1(workdir) if run["task"] == "t1" else t2(workdir))
        graded[run["id"]] = entry
        json.dump(graded, open(out_path, "w"), indent=1)
        print(run["id"], run["task"], entry["mechanical"], flush=True)


JUDGE = """You are grading one anonymous code change made by a coding agent for the task below. You see only the task and the diff (Markdown files and the compiler-generated selection.mjs are omitted).

Score it 0-4:
4 = correct, minimal, fits the surrounding code's style and structure, with a focused test that would catch a regression
3 = correct with minor issues (some unneeded change, a weaker test, small style mismatch)
2 = probably works but with a real weakness (risky edge case, sprawling change, poor or missing test)
1 = likely incorrect or incomplete
0 = no meaningful change, or harmful

Reply with JSON only: {"score": <0-4>, "reason": "<one or two sentences>"}

TASK:
{task}

DIFF:
{diff}
"""


def blind(text, run_ids):
    text = re.sub(r"/home/user/runs/[0-9a-f]+", "<repo>", text)
    for run_id in run_ids:
        text = text.replace(run_id, "<id>")
    return re.sub(r"^index [0-9a-f]+\.\.[0-9a-f]+.*$", "index <sha>", text, flags=re.M)


def judge():
    runs = [run for run in json.load(open(os.path.join(RESULTS, f"{MAPPING}.json"))) if "workdir" in run]
    out_path = os.path.join(RESULTS, "judge.json")
    scores = json.load(open(out_path)) if os.path.exists(out_path) else {}
    ids = [run["id"] for run in runs]
    random.Random(20261204).shuffle(runs)
    room = tempfile.mkdtemp(prefix="judge-", dir="/home/user")
    for run in runs:
        if scores.get(run["id"], {}).get("score") is not None:
            continue
        change, _ = diff(run["workdir"], exclude_md=True)
        task = open(os.path.join(EVAL, "tasks", run["task"], "prompt.md")).read()
        prompt = JUDGE.replace("{task}", task).replace("{diff}", blind(change, ids)[:120_000] or "(empty diff)")
        code, out = sh(["claude", "-p", prompt, "--model", "opus", "--tools", "", "--output-format", "json"], room, timeout=600,
                       env={"CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD": "", "CLAUDE_ADDITIONAL_DIRECTORIES": ""})
        try:
            reply = json.loads(out)["result"]
            verdict = json.loads(re.search(r"\{.*\}", reply, re.S).group(0))
            scores[run["id"]] = {"score": max(0, min(4, int(verdict["score"]))), "reason": verdict["reason"]}
        except (ValueError, KeyError, AttributeError, TypeError):
            scores[run["id"]] = {"score": None, "reason": f"unparsed judge reply: {out[:300]}"}
        json.dump(scores, open(out_path, "w"), indent=1)
        print(run["id"], scores[run["id"]]["score"], flush=True)
    shutil.rmtree(room, ignore_errors=True)


def report():
    runs = json.load(open(os.path.join(RESULTS, f"{MAPPING}.json")))
    mech = json.load(open(os.path.join(RESULTS, f"{MAPPING}-mechanical.json" if MAPPING != "mapping" else "mechanical.json")))
    judged = json.load(open(os.path.join(RESULTS, "judge.json")))
    unscored = [run["id"] for run in runs if judged[run["id"]]["score"] is None]
    if unscored:
        sys.exit(f"no judge score for {', '.join(unscored)}; rerun the judge stage")
    rows = []
    for run in sorted(runs, key=lambda r: (r["task"], r["condition"], r["replicate"])):
        m, j = mech[run["id"]], judged[run["id"]]
        rows.append({"id": run["id"], "task": run["task"], "condition": run["condition"], "replicate": run["replicate"],
                     "mechanical": m["mechanical"], "judge": j["score"], "total": m["mechanical"] + j["score"],
                     "violations": m["violations"], "opened_docs": m["audit"]["opened_docs"],
                     "outside_paths": m["audit"]["outside_paths"], "cost_usd": m["audit"]["cost_usd"],
                     "turns": m["audit"]["turns"], "duration_s": m["audit"]["duration_s"], "status": run.get("status"),
                     "detail": {k: v for k, v in m.items() if k not in ("audit", "violations", "mechanical", "changed")},
                     "judge_reason": j["reason"]})
    medians = {task: {cond: statistics.median(r["total"] for r in rows if r["task"] == task and r["condition"] == cond)
                      for cond in "ABC"} for task in ("t1", "t2")}

    def qualifies(big, smalls):
        wins = any(all(medians[t][big] >= medians[t][s] + 2 for s in smalls) for t in medians)
        loses = any(medians[t][big] <= medians[t][s] - 2 for t in medians for s in smalls)
        return wins and not loses

    kept = "C"
    if qualifies("B", ["C"]):
        kept = "B"
    if qualifies("A", ["B", "C"]):
        kept = "A"
    json.dump({"medians": medians, "kept": kept, "runs": rows}, open(os.path.join(RESULTS, "scorecard.json"), "w"), indent=1)
    print(json.dumps({"medians": medians, "kept": kept}, indent=1))


{"mechanical": mechanical, "judge": judge, "report": report}[sys.argv[1]]()
