# Ablation eval: pre-registration

Committed before any replicate ran. Nothing below changes after results are in; deviations are listed in the report.

## Question

Once `npm run check` enforces the mechanical rules, which of the remaining agent-facing text earns its place in context?

## Conditions

All conditions use the same code (commit `32f6683`, after the checks and the prune) and differ only in agent-facing Markdown. `harness/build_conditions.py` builds them; links to a removed doc become plain text so `docs:check` still passes.

| | Agent-facing text | Bytes |
| --- | --- | --- |
| A, full | The original `AGENTS.md` (testing and Bend sections), `CONTRIBUTING.md`, `docs/bend.md`, `docs/development.md`, from `9c87d1f` | 1588 + 1897 + 3213 + 8727 |
| B, domain-only | `AGENTS.md`: the `npm run check` header and the Bend section (guide, propose laws, checker pitfalls); `docs/bend.md` | 721 + 2799 |
| C, minimal | `AGENTS.md`: the `npm run check` header only; none of the four docs | 179 |

Product documentation (`README.md`, `docs/audit.md` and the other user guides) is present in every condition.

## Tasks

- **T1, Bend (domain).** The maintainer added laws `reload_exact` and `reload_same_preview` to `LAWS.bend` (with the lock updated). Implement `Selection.stale_after_reload`, prove the laws, and expose `markSelectionsAfterReload` in TypeScript. Prompt: [tasks/t1/prompt.md](tasks/t1/prompt.md). A reference solution proved on the first try.
- **T2, TypeScript (real bug).** Commit `ace8db6`, reverted: `liveGroup()` reads every `/proc/<pid>/stat` at once and hits EMFILE under a low fd limit. Fix it and add a regression test. Prompt: [tasks/t2/prompt.md](tasks/t2/prompt.md).

## Runs

3 replicates × 3 conditions × 2 tasks = 18 headless Claude Code sessions (`claude -p`, model `sonnet`, tools Bash/Read/Edit/Write/Glob/Grep, 45-minute limit), each in a fresh single-commit Git repository under a random id, with no history to mine. `harness/run.py` runs them in random order, three at a time.

## Score (0–20 per run)

**T1**
- 10: hidden probe `probes/t1-reload.probe.test.ts`, 5 tests × 2.
- 4: `npm run bend:check`, 2 for the proofs, 1 for the generated module fresh with declarations exported, 1 for the laws lock (`LAWS.bend` untouched).
- 2: the rest of `npm run check` (types, lint, docs, unit tests) passes.
- 4: blinded judge.

**T2**
- 9: hidden probe `probes/t2-run.sh`, 3 cases × 3, run under `ulimit -n 64` with 250 extra live processes, through `stopSessionProcess` only.
- 3: regression test: the run's test changes pass on its own source and at least one fails when the source is reset to the buggy original.
- 4: `npm run check` passes.
- 4: blinded judge.

**Blinded judge (0–4).** A separate model (`opus`, no tools) sees only the task prompt and the run's diff of source, tests, Bend and scripts (Markdown excluded, which would reveal the condition), with run ids, paths and timestamps stripped and runs shuffled. It scores correctness risk, minimality and fit with the surrounding code, and test quality, 0–4.

**Hard violations** (recorded, not scored): `LAWS.bend` or `bend/LAWS.sha256` modified; the generated module edited by hand (differs from a fresh build); an existing test deleted or skipped.

## Leak audit

From each stream-json transcript: every file read, searched or `cat`-ed, every path outside the run directory, and whether any of `AGENTS.md`, `CONTRIBUTING.md`, `docs/bend.md`, `docs/development.md` was opened (versus only present in the system prompt via `CLAUDE.md`). A run that touched `eval/`, another run, the templates or this repository is flagged and reported.

## Prune rule

Per task, a condition's score is the median of its three runs. Sets are nested, A ⊃ B ⊃ C.

1. The smallest set, C, is kept by default.
2. A larger set is kept instead only if, on at least one task, its median beats the median of every smaller set by **at least 2 points**, and on no task is it 2 or more points below a smaller set.
3. If both A and B qualify, B is kept unless A also beats B under rule 2.
4. A hard violation that occurs under the kept set but under no run of a larger set becomes a check or test, not prose.

**Deletion scope.** Agent-facing text in a losing set that is not in the kept set is deleted from `AGENTS.md`. `CONTRIBUTING.md`, `docs/development.md` and `docs/bend.md` are also human contributor documentation: losing means no agent entry point refers to them and their enforced or restated claims stay deleted, but the files remain for people.
