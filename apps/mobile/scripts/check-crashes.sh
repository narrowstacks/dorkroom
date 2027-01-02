#!/usr/bin/env bash
# Prints what crashed since the log was last cleared, with native backtraces,
# and fails if the app did. Android opens a crashed app again so quickly that a
# flow can pass over a crash, so each run on the emulator ends with this.
set -uo pipefail
echo '== crashes and JavaScript errors'
adb logcat -d | grep -E 'FATAL EXCEPTION| [EW] ReactNativeJS|Fatal signal' | tail -60
# Not one pipe into grep -q: with pipefail, adb's broken pipe would hide a match.
crashes="$(adb logcat -b crash -d)"
echo "$crashes" | cut -c1-240 | tail -200
if grep -qE '(pid [0-9]+ \(dorkroom\.mobile\)|>>> art\.dorkroom\.mobile <<<|Process: art\.dorkroom\.mobile)' <<<"$crashes"; then
  echo 'The app crashed.'
  exit 1
fi
