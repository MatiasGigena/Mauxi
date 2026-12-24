#!/usr/bin/env bash
# Runs each T2 probe case in a candidate checkout ($1), in its own process with
# a 64-fd limit while 250 extra processes are alive. Prints one JSON object.
set -u
probe="$(cd "$(dirname "$0")" && pwd)/t2-session-cleanup.probe.ts"
cd "$1"
pids=()
for _ in $(seq 250); do sleep 120 & pids+=($!); done
merged="{}"
for case in dead_group_resolves orphan_descendant_detected live_group_stopped; do
  out=$(bash -c "ulimit -n 64 && npx tsx '$probe' $case" 2>&1 | tail -n 1)
  echo "$out" | python3 -c 'import json,sys; json.loads(sys.stdin.read())' 2>/dev/null || out="{\"$case\": \"crashed\"}"
  merged=$(python3 -c 'import json,sys; a=json.loads(sys.argv[1]); a.update(json.loads(sys.argv[2])); print(json.dumps(a))' "$merged" "$out")
done
kill "${pids[@]}" 2>/dev/null
wait 2>/dev/null
echo "$merged"
