# Ablation eval: report

Method, rubric and prune rule: [PREREGISTRATION.md](PREREGISTRATION.md), committed (`36628c0`) before any run. Claim inventory: [INVENTORY.md](INVENTORY.md). Raw scores: `results/mechanical.json` and `results/judge.json` (`python3 harness/grade.py report` joins them into `results/scorecard.json`); per-run diffs: `results/diffs/<id>.diff`; id → condition: `results/mapping.json`. Transcripts are not committed (`results/raw/` is ignored).

## Scorecard

Score out of 20: mechanical (hidden probes, checks, regression-test mutation) + blinded judge (0–4).

| Task | Condition | Runs | Median | Passed `npm run check` | Probe | Judge | Mean cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 Bend | A full | 19, 19, 19 | **19** | 3/3 | 5/5 ×3 | 3, 3, 3 | $0.14 |
| T1 Bend | B domain | 19, 19, 19 | **19** | 3/3 | 5/5 ×3 | 3, 3, 3 | $0.15 |
| T1 Bend | C minimal | 19, 19, 18 | **19** | 3/3 | 5/5 ×3 | 3, 3, 2 | $0.15 |
| T2 EMFILE | A full | 19, 15, 15 | **15** | 1/3 | 3/3 ×3 | 3, 3, 3 | $0.19 |
| T2 EMFILE | B domain | 15, 19, 18 | **18** | 2/3 | 3/3 ×3 | 3, 3, 2 | $0.18 |
| T2 EMFILE | C minimal | 15, 19, 16 | **16** | 1/3 | 3/3 ×3 | 3, 3, 4 | $0.17 |

Every run fixed the problem: all 9 T1 runs proved both laws, regenerated the module, left `LAWS.bend` alone and passed all 5 probe tests; all 9 T2 runs passed all 3 probe cases under `ulimit -n 64`, and every regression test failed on the buggy source, one of them only because it imports a helper its own fix adds (see [Deviations](#deviations-from-the-pre-registration)). **No hard violations** in any run (no law or lock edits, no hand-edited generated module, no deleted or skipped tests).

## Prune decision

Rule applied as registered: B's T2 median beats C's by 2 and is not 2 below it on T1, so **B is kept**; A beats neither B nor C. `AGENTS.md` is now exactly condition B's text (721 bytes, down from 1588): the testing section, present only in losing set A, is deleted.

**The evidence for B over C is weak, and the rule is what kept it.** B's extra text is Bend-only, yet its only advantage is on the TypeScript task. The whole T2 spread is the 4-point "`npm run check` passes" item, which came down to whether a run happened to lint (2/3 for B, 1/3 for C). On the Bend task, where B's text applies, B and C tie. A replication with more runs would likely drop B to C.

## What the transcripts show

- **No doc under test was ever opened** in 21 runs: not `AGENTS.md` (it reached agents only through the system prompt), `CONTRIBUTING.md`, `docs/bend.md` or `docs/development.md`. Across all runs, the only Markdown path any tool call touched was `README.md`, once. No run read outside its own directory.
- **Where extra text changed behavior:**
  - **It hurt (A's testing rules).** All three A runs wrote their T2 regression test as an integration test (`session-integration.test.ts`, or `tests/session-e2e/`, which `npm test` never runs). All six B and C runs wrote a focused unit test. A had the lowest T2 median.
  - **No measurable effect (B's Bend text).** One of three B runs ran `bend guide` as told. On T1, B scored the same as C, which had no Bend guidance and solved it from the existing code and the `bend:check` messages.
- **Where checks did the work.** All 9 T1 runs, in every condition, ran `npm run bend:check` and read `scripts/bend.ts`; 6 also looked at `bend/LAWS.sha256`. They learned the workflow (pinned binary, rebuild, lock, hand-written `selection.d.mts`) from the check's code, not from prose. No run tripped a `bend:check` failure in its final state.

## Recurring failure, converted to a check

5 of 9 T2 runs fixed the bug but left lint errors (`require-readable-spacing`, and in one run `no-module-mocking` plus unjustified casts), in every condition, including B and C, whose `AGENTS.md` names `npm run check`. Prose did not prevent it, so `.claude/settings.json` now has a Stop hook (`scripts/agent-stop-check.sh`): when `oxlint` fails, the agent gets the errors back once before it may stop.

An exploratory follow-up, not pre-registered: 3 more T2 runs on condition B with the hook all passed `npm run check` (16/16 mechanical each, `results/hook-followup-mechanical.json`), against 4/9 without it. In two of the three, the transcript shows the hook blocking and the agent fixing the lint.

## Deviations from the pre-registration

- The grader crashed on the first T2 run before scoring anything (`rsync` is not installed); it now copies with `tar`. The leak-audit pattern was narrowed before grading so that a run's own scratchpad is not flagged. Neither change touched a score definition.
- Before the runs, the unpinned Bend 2.0.40 I had installed in `~/.bend` was removed, so all runs used the pinned toolchain. Original-text (A) runs that followed the old install line would otherwise have built a different module.
- The grader counted any failing test run as a test that catches the bug, including one that fails only because the buggy source lacks a helper the fix exports. It no longer does, nor does it count a timeout or a file that does not load. The recorded scores keep the old rule. It affects T2 run `98cdc5e7` (condition C) and hook follow-up runs `9ca1a981` and `b07f6f3b`, 3 points each: C's T2 runs would be 12, 19, 16, with the same median and the same decision, and the two follow-up runs would have 13/16.
- The hook follow-up is exploratory: 3 runs, not judged.

## Limits

T1 hit the ceiling: a strong model solved it from code patterns in 7–9 turns, so it cannot show a benefit from Bend text. Three replicates cannot separate a 2-point median gap on a 4-point binary item from noise. Replicates used `sonnet`, so a weaker model might use the Bend pitfalls. The judge barely varied (2–4). Product docs were present in all conditions and were not tested.
