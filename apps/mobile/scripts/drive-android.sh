#!/usr/bin/env bash
# Runs inside the emulator step of .github/workflows/mobile-screens.yml.
# Usage: drive-android.sh screens|jobs
set -uo pipefail
cd "$(dirname "$0")/.."
out="${RUNNER_TEMP:-/tmp}/captures"
mkdir -p "$out"
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb logcat -c
status=0
run() {
  name="$(basename "$1" .yaml)"
  mkdir -p "$out/$name"
  maestro test --test-output-dir "$out/$name" "$1" || status=1
}
if [ "${1:-screens}" = screens ]; then
  for flow in .maestro/flows/*.yaml; do run "$flow"; done
else
  adb shell mkdir -p /sdcard/Documents/dorkroom-ci
  adb shell rm -f '/sdcard/Documents/dorkroom-ci/*'
  for flow in .maestro/jobs/[0-9]*.yaml .maestro/jobs/android-only/[0-9]*.yaml; do
    case "$flow" in *largest-text*) adb shell settings put system font_scale 2.0 ;; esac
    run "$flow"
    adb shell settings put system font_scale 1.0
    # A flow that stops half way can leave the network off.
    adb shell cmd connectivity airplane-mode disable
  done
fi
echo '== crashes and JavaScript errors'
adb logcat -d | grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|Fatal signal' | tail -60
exit "$status"
