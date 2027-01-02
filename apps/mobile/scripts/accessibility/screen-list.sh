#!/usr/bin/env bash
# Prints the audit's screens, `base` or `extra`, as `name<TAB>path<TAB>press`.
set -uo pipefail
here="$(dirname "$0")"
if [ "$1" = base ]; then
  node "$here/report.ts" screens base
else
  # Any recipe will do. Without one the detail screen shows its empty state, and
  # the audit would pass a screen it never saw, so stop instead.
  recipe="$(curl -fsS --retry 3 'https://dorkroom.art/api/combinations?limit=1' | jq -er '.data[0].uuid')" || exit 1
  node "$here/report.ts" screens extra | sed "s/{recipe}/$recipe/"
fi
