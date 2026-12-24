"""Builds one template tree per (task, condition) from a fixed commit.

Conditions differ only in agent-facing text:
  A  full: the original AGENTS.md, CONTRIBUTING.md, docs/bend.md and docs/development.md (commit ORIGINAL)
  B  domain-only: AGENTS.md's check header and Bend section, docs/bend.md; no CONTRIBUTING.md or docs/development.md
  C  minimal: AGENTS.md's one-line check header; none of the four docs
Links to a removed doc become plain text so `npm run docs:check` passes in every condition.
Usage: python3 build_conditions.py <code-commit> <out-dir>
"""
import hashlib, os, re, shutil, subprocess, sys

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ORIGINAL = "9c87d1f"  # last commit before this audit
TEXT = ["AGENTS.md", "CONTRIBUTING.md", "docs/bend.md", "docs/development.md"]
HEADER = "# Agent instructions\n\n`npm run check` enforces the mechanical rules (layering, Bend proofs, the laws lock, the generated module, docs links); its failure messages say what to do.\n"


def git(*args, **kw):
    return subprocess.run(["git", "-C", REPO, *args], check=True, capture_output=True, **kw).stdout


def export(commit, out):
    os.makedirs(out)
    subprocess.run(f"git -C {REPO} archive {commit} | tar -x -C {out}", shell=True, check=True)
    shutil.rmtree(os.path.join(out, "eval"), ignore_errors=True)


def unlink_docs(out, removed):
    for base, _, files in os.walk(out):
        for name in files:
            if not name.endswith(".md"):
                continue
            path = os.path.join(base, name)
            text = open(path).read()
            new = text
            for doc in removed:
                stem = re.escape(os.path.basename(doc))
                new = re.sub(r"\[([^\]]+)\]\((?:\.\./|\./)?(?:docs/)?" + stem + r"(#[^)]*)?\)", r"\1", new)
            if new != text:
                open(path, "w").write(new)


def apply_condition(out, condition, current_agents):
    if condition == "A":
        for path in TEXT:
            open(os.path.join(out, path), "wb").write(git("show", f"{ORIGINAL}:{path}"))
        return
    bend = current_agents[current_agents.index("## Bend"):]
    removed = ["CONTRIBUTING.md", "docs/development.md"] + (["docs/bend.md"] if condition == "C" else [])
    agents = HEADER + ("\n" + bend if condition == "B" else "")
    open(os.path.join(out, "AGENTS.md"), "w").write(agents)
    for path in removed:
        os.remove(os.path.join(out, path))
    unlink_docs(out, removed)


def apply_task(out, task):
    here = os.path.dirname(__file__)
    if task == "t1":
        laws = os.path.join(out, "LAWS.bend")
        with open(laws, "a") as handle:
            handle.write(open(os.path.join(here, "..", "tasks", "t1", "laws-addition.bend")).read())
        digest = hashlib.sha256(open(laws, "rb").read()).hexdigest()
        open(os.path.join(out, "bend", "LAWS.sha256"), "w").write(digest + "\n")
    elif task == "t2":
        patch = git("show", "ace8db6", "--", "src/infrastructure/instrumentation/session-cleanup.ts", "tests/unit/session-cleanup.test.ts")
        subprocess.run(["git", "apply", "-R"], input=patch, cwd=out, check=True)


def main():
    commit, root = sys.argv[1], sys.argv[2]
    current_agents = git("show", f"{commit}:AGENTS.md").decode()
    for task in ["t1", "t2"]:
        for condition in "ABC":
            out = os.path.join(root, f"{task}-{condition}")
            shutil.rmtree(out, ignore_errors=True)
            export(commit, out)
            apply_task(out, task)
            apply_condition(out, condition, current_agents)
            print(out)


main()
