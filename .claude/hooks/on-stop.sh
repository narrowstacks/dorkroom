#!/usr/bin/env bash
# Stop hook: before Claude ends a turn, run scripts/check.sh and send Claude
# back to work (exit 2, reason on stderr) if it fails.
#
# - Skips when nothing changed since the last passing run (fingerprint of HEAD
#   plus the working tree), so question-only turns cost nothing.
# - Gives up after 3 consecutive failures in a session, so an impossible
#   check cannot loop forever. CI still runs the full gate on the PR.
set -uo pipefail

input=$(cat)
session=$(printf '%s' "$input" | jq -r '.session_id // "unknown"')

root=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "not a git repo, skipping"; exit 0; }
cd "$root" || exit 0
state="$(git rev-parse --git-dir)/claude-stop-hook"
mkdir -p "$state"

fingerprint=$( { git rev-parse HEAD; git status --porcelain; git diff HEAD; } | shasum | cut -d' ' -f1)
if [ "$(cat "$state/last-pass" 2>/dev/null)" = "$fingerprint" ]; then
  echo "no changes since last passing check"
  exit 0
fi

count_file="$state/$session.failures"
failures=$(cat "$count_file" 2>/dev/null || echo 0)
if [ "$failures" -ge 3 ]; then
  echo "check.sh failed 3 times this session; not blocking again" >&2
  echo "giving up"
  exit 0
fi

log="$state/last-run.log"
if bash scripts/check.sh >"$log" 2>&1; then
  echo "$fingerprint" >"$state/last-pass"
  rm -f "$count_file"
  echo "scripts/check.sh passed"
  exit 0
fi

echo $((failures + 1)) >"$count_file"
{
  echo "scripts/check.sh failed (attempt $((failures + 1)) of 3). Fix the failures below before finishing:"
  grep -E 'FAILED|error|Error|✗|×|failed' "$log" | head -60
  echo "(full log: $log)"
} >&2
echo "check failed"
exit 2
