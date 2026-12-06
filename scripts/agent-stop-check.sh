#!/usr/bin/env bash
# Claude Code Stop hook: an agent may not finish with lint errors in the tree.
# In the ablation eval 5 of 9 runs fixed the bug but left lint errors behind,
# even when AGENTS.md said `npm run check` enforces them. Exit 2 hands stderr
# back to the agent; on the retry (stop_hook_active) it is allowed to stop.
set -u
input=$(cat)
case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0;; esac
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -z "$(git status --porcelain 2>/dev/null)" ] && exit 0
if ! out=$(npx oxlint --quiet 2>&1); then
  printf 'npm run lint fails; fix these before finishing (`npm run lint:fix` fixes spacing), then run `npm run check`:\n%s\n' "$out" >&2
  exit 2
fi
