#!/usr/bin/env bash
# Audits every screen on the iPhone Simulator with XCTest's accessibility audit.
# Runs in the ios-accessibility job of .github/workflows/mobile-screens.yml.
set -uo pipefail
cd "$(dirname "$0")/../.."
audit="$PWD/scripts/accessibility"
out="${RUNNER_TEMP:-/tmp}/accessibility-ios"
mkdir -p "$out"
udid="$(bash scripts/simulator-udid.sh)" || exit 1
xcodebuild -version
xcodebuild build-for-testing -project "$audit/ios/AccessibilityAudit.xcodeproj" \
  -scheme AccessibilityAudit -destination "platform=iOS Simulator,id=$udid" \
  -derivedDataPath "$audit/ios/build" >"$out/build.log" 2>&1 || {
  grep -E 'error:|FAILED' "$out/build.log" | head -40
  tail -40 "$out/build.log"
  exit 1
}
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" ios/build/Build/Products/Release-iphonesimulator/Dorkroom.app || exit 1

# run_audit <base|extra> <default|largest>
run_audit() {
  local set="$1" size="$2" category=large
  [ "$size" = largest ] && category=accessibility-extra-extra-extra-large
  xcrun simctl ui "$udid" content_size "$category"
  echo "== $set screens at the $size text size ($(xcrun simctl ui "$udid" content_size))"
  bash "$audit/screen-list.sh" "$set" >"$out/$set-screens.tsv" || return 1
  # A busy Mac can kill the test runner before its first test; that one is
  # started again.
  local log="$out/$set-$size.log"
  for _ in 1 2 3; do
    TEST_RUNNER_AUDIT_SCREENS="$out/$set-screens.tsv" \
      TEST_RUNNER_AUDIT_OUT="$out/$size" \
      TEST_RUNNER_AUDIT_SIZE="$size" \
      xcodebuild test-without-building -project "$audit/ios/AccessibilityAudit.xcodeproj" \
      -scheme AccessibilityAudit -destination "platform=iOS Simulator,id=$udid" \
      -derivedDataPath "$audit/ios/build" -parallel-testing-enabled NO \
      >"$log" 2>&1 && return 0
    grep -q 'never finished bootstrapping' "$log" || break
    echo 'The test runner did not start.'
  done
  # Findings do not fail the test, so this is the audit itself breaking.
  echo "The audit did not run cleanly:"
  grep -E 'error:|failed|crash' "$log" | head -30
  tail -15 "$log"
  return 1
}

status=0
run_audit base default || status=1
run_audit base largest || status=1
xcrun simctl ui "$udid" content_size large
export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000
if ! maestro --device "$udid" test --test-output-dir "$out/seed" .maestro/seed-film-log.yaml; then
  status=1
  mkdir -p "$out/failing"
  find "$out/seed" -name '*.png' -exec cp {} "$out/failing/" \;
fi
run_audit extra default || status=1
run_audit extra largest || status=1
node "$audit/report.ts" report ios "$out" || status=1
exit "$status"
