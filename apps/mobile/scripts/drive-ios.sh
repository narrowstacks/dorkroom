#!/usr/bin/env bash
# Runs in the iOS job of .github/workflows/mobile-screens.yml.
set -uo pipefail
cd "$(dirname "$0")/.."
out="${RUNNER_TEMP:-/tmp}/captures"
mkdir -p "$out"
udid="$(bash scripts/simulator-udid.sh)"
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" ios/build/Build/Products/Release-iphonesimulator/Dorkroom.app
# The first start of Maestro's driver on a cold runner takes over two minutes.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000
xcrun simctl launch "$udid" art.dorkroom.mobile || true
sleep 15
xcrun simctl io "$udid" screenshot "$out/first-launch.png"
status=0
for flow in .maestro/flows/*.yaml; do
  name="$(basename "$flow" .yaml)"
  mkdir -p "$out/$name"
  maestro --device "$udid" test --test-output-dir "$out/$name" "$flow" || status=1
done
echo '== crash reports'
ls "$HOME/Library/Logs/DiagnosticReports" 2>/dev/null | grep -i dorkroom | tail
exit "$status"
