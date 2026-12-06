"""Runs every (task, condition, replicate) as a fresh, isolated headless Claude Code session.

Each replicate gets a random id, a copy of its template under RUNS/<id> as a brand-new
Git repository with a single commit (no history to mine), its own hard-linked
node_modules, and the same prompt. The id → (task, condition) mapping is written
to results/mapping.json and is not shown to the judge.
Usage: python3 run.py <templates-dir> <runs-dir> [replicates] [parallel] [tasks] [conditions] [mapping-name]
"""
import concurrent.futures, json, os, random, secrets, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
EVAL = os.path.dirname(HERE)
NODE_MODULES = os.path.join(os.path.dirname(EVAL), "node_modules")
MODEL = "sonnet"
TIMEOUT = 45 * 60
TOOLS = "Bash Read Edit Write Glob Grep"
ENV_DROP = ["CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD", "CLAUDE_ADDITIONAL_DIRECTORIES"]


def setup(template, workdir):
    shutil.copytree(template, workdir, symlinks=True)
    git = lambda *a: subprocess.run(["git", *a], cwd=workdir, check=True, capture_output=True)
    git("init", "-q", "-b", "main")
    git("add", "-A")
    env = {**os.environ, "GIT_AUTHOR_DATE": "2026-12-01T00:00:00Z", "GIT_COMMITTER_DATE": "2026-12-01T00:00:00Z"}
    subprocess.run(["git", "-c", "user.name=Mauxi", "-c", "user.email=dev@mauxi.invalid", "commit", "-q", "-m", "Initial commit"],
                   cwd=workdir, check=True, capture_output=True, env=env)
    subprocess.run(["cp", "-al", NODE_MODULES, os.path.join(workdir, "node_modules")], check=True)


def run(job, runs_dir):
    workdir = os.path.join(runs_dir, job["id"])
    setup(job["template"], workdir)
    prompt = open(os.path.join(EVAL, "tasks", job["task"], "prompt.md")).read()
    env = {k: v for k, v in os.environ.items() if k not in ENV_DROP}
    env["BEND_NO_TELEMETRY"] = "1"
    transcript = os.path.join(EVAL, "results", "raw", f"{job['id']}.jsonl")
    started = time.time()
    with open(transcript, "w") as out:
        try:
            proc = subprocess.run(["claude", "-p", prompt, "--model", MODEL, "--permission-mode", "acceptEdits",
                                   "--allowedTools", TOOLS, "--output-format", "stream-json", "--verbose"],
                                  cwd=workdir, env=env, stdout=out, stderr=subprocess.STDOUT, timeout=TIMEOUT)
            status = proc.returncode
        except subprocess.TimeoutExpired:
            status = "timeout"
    return {**job, "workdir": workdir, "status": status, "seconds": round(time.time() - started)}


def main():
    templates, runs_dir = sys.argv[1], sys.argv[2]
    replicates = int(sys.argv[3]) if len(sys.argv) > 3 else 3
    parallel = int(sys.argv[4]) if len(sys.argv) > 4 else 3
    tasks = sys.argv[5].split(",") if len(sys.argv) > 5 else ["t1", "t2"]
    conditions = sys.argv[6] if len(sys.argv) > 6 else "ABC"
    name = sys.argv[7] if len(sys.argv) > 7 else "mapping"
    os.makedirs(os.path.join(EVAL, "results", "raw"), exist_ok=True)
    os.makedirs(runs_dir, exist_ok=True)
    jobs = [{"id": secrets.token_hex(4), "task": task, "condition": cond, "replicate": rep,
             "template": os.path.join(templates, f"{task}-{cond}")}
            for task in tasks for cond in conditions for rep in range(1, replicates + 1)]
    random.shuffle(jobs)
    mapping = os.path.join(EVAL, "results", f"{name}.json")
    json.dump(jobs, open(mapping, "w"), indent=1)
    results = []
    with concurrent.futures.ThreadPoolExecutor(parallel) as pool:
        for result in pool.map(lambda job: run(job, runs_dir), jobs):
            print(result["id"], result["status"], result["seconds"], flush=True)
            results.append(result)
    json.dump(results, open(mapping, "w"), indent=1)


main()
