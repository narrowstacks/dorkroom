#!/usr/bin/env bash
# Fast local gate, run by the Claude Code Stop hook (.claude/hooks/on-stop.sh)
# and usable by hand. Lints the whole repo (about a second), then runs unit
# tests and typecheck only for workspaces that changed against main.
#
# The full gate (`bun run test`: build, doctor, serverless tests) stays in CI,
# which is a required check on main. Keep this script under two minutes.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 1

fail=0
step() {
  echo "== $*"
  "$@" || { echo "FAILED: $*"; fail=1; }
}

step bun run lint
step bun run lint:root
step bunx turbo run test typecheck test:docs --affected --output-logs=errors-only

exit "$fail"
