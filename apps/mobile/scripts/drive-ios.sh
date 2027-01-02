#!/usr/bin/env bash
# Runs in the iOS job of .github/workflows/mobile-screens.yml.
# Usage: drive-ios.sh screens|jobs
set -uo pipefail
cd "$(dirname "$0")/.."
out="${RUNNER_TEMP:-/tmp}/captures"
mkdir -p "$out"
udid="$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
phones = [(r, d) for r, ds in devices.items() if "iOS-26" in r for d in ds if d["name"].startswith("iPhone 17")]
print(sorted(phones, key=lambda p: (p[0], p[1]["name"] == "iPhone 17"))[-1][1]["udid"])')"
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" ios/build/Build/Products/Release-iphonesimulator/Dorkroom.app
# The first start of Maestro's driver on a cold runner takes over two minutes.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000
xcrun simctl launch "$udid" art.dorkroom.mobile || true
sleep 15
xcrun simctl io "$udid" screenshot "$out/first-launch.png"
status=0
run() {
  name="$(basename "$1" .yaml)"
  mkdir -p "$out/$name"
  maestro --device "$udid" test --test-output-dir "$out/$name" "$1" || status=1
}
if [ "${1:-screens}" = screens ]; then
  for flow in .maestro/flows/*.yaml; do run "$flow"; done
else
  for flow in .maestro/jobs/[0-9]*.yaml; do
    case "$flow" in
      # The Simulator has no airplane mode, so these would prove nothing.
      *airplane*) continue ;;
      *largest-text*) xcrun simctl ui "$udid" content_size accessibility-extra-extra-extra-large ;;
    esac
    run "$flow"
    xcrun simctl ui "$udid" content_size large
  done
fi
echo '== crash reports'
ls "$HOME/Library/Logs/DiagnosticReports" 2>/dev/null | grep -i dorkroom | tail
exit "$status"
