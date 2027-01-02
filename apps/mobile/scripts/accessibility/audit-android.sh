#!/usr/bin/env bash
# Audits every screen on the emulator with Google's Accessibility Test Framework.
# Runs inside the emulator step of the android-accessibility job of
# .github/workflows/mobile-screens.yml, after the audit APK was built.
set -uo pipefail
cd "$(dirname "$0")/../.."
audit="$PWD/scripts/accessibility"
out="${RUNNER_TEMP:-/tmp}/accessibility-android"
auditor=art.dorkroom.accessibilityaudit
mkdir -p "$out"
# -g: a permission dialog would cover the screen under audit.
adb install -r -g android/app/build/outputs/apk/release/app-release.apk || exit 1
adb install -r "$audit/android/build/outputs/apk/debug/accessibility-audit-debug.apk" || exit 1
# "Dorkroom isn't responding" on a slow runner would cover it too.
adb shell settings put global hide_error_dialogs 1
adb logcat -c

# run_audit <base|extra> <default|largest>
run_audit() {
  local set="$1" size="$2" scale=1.0 screens log
  [ "$size" = largest ] && scale=2.0
  adb shell settings put system font_scale "$scale"
  echo "== $set screens at the $size text size (font scale $(adb shell settings get system font_scale))"
  bash "$audit/screen-list.sh" "$set" >"$out/$set-screens.tsv" || return 1
  screens="$(base64 <"$out/$set-screens.tsv" | tr -d '\n')"
  log="$out/$set-$size.log"
  adb shell am instrument -w -e size "$size" -e screens "$screens" \
    "$auditor/.AuditInstrumentation" 2>&1 | tee "$log"
  # `am instrument` exits 0 whatever happened.
  grep -q 'audit=finished' "$log"
}

status=0
run_audit base default || status=1
run_audit base largest || status=1
adb shell settings put system font_scale 1.0
maestro test --test-output-dir "$out/seed" .maestro/seed-film-log.yaml || status=1
run_audit extra default || status=1
run_audit extra largest || status=1
adb exec-out run-as "$auditor" tar -cf - -C files default largest | tar -xf - -C "$out" || status=1
echo '== crashes and JavaScript errors'
adb logcat -d | grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|Fatal signal' | tail -60
node "$audit/report.ts" report android "$out" || status=1
exit "$status"
