#!/usr/bin/env bash
# Runs inside the emulator step of .github/workflows/mobile-screens.yml.
set -uo pipefail
cd "$(dirname "$0")/.."
out="${RUNNER_TEMP:-/tmp}/captures"
mkdir -p "$out"
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb logcat -c
status=0
for flow in .maestro/flows/*.yaml; do
  name="$(basename "$flow" .yaml)"
  mkdir -p "$out/$name"
  maestro test --test-output-dir "$out/$name" "$flow" || status=1
done
echo '== crashes and JavaScript errors'
adb logcat -d | grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|Fatal signal' | tail -60
exit "$status"
