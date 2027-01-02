#!/usr/bin/env bash
# Temporary: looks for the conditions that bring out the cold-start crash.
set -uo pipefail
cd "$(dirname "$0")/../../apps/mobile"
how="$1"; app=art.dorkroom.mobile
adb install -r -g android/app/build/outputs/apk/release/app-release.apk || exit 1
adb shell settings put global hide_error_dialogs 1
adb logcat -G 16M; adb logcat -b all -c
busy() { adb shell "for i in \$(seq $1); do (while :; do :; done) & done; sleep 2400" >/dev/null 2>&1 & }
case "$how" in load|link-load|maestro-load) busy 4 ;; load-heavy) busy 12 ;; esac
end=$((SECONDS + 1900)); n=0
case "$how" in
maestro*)
  printf 'appId: %s\n---\n- repeat:\n    times: 40\n    commands:\n      - launchApp\n      - extendedWaitUntil:\n          visible: Settings\n          timeout: 15000\n          optional: true\n' "$app" >/tmp/again.yaml
  while [ $SECONDS -lt $end ]; do maestro test /tmp/again.yaml | tail -2; n=$((n + 40)); done ;;
seed)
  while [ $SECONDS -lt $end ]; do adb shell pm clear "$app" >/dev/null; maestro test .maestro/seed-film-log.yaml | grep FAILED; n=$((n + 5)); done ;;
*)
  while [ $SECONDS -lt $end ]; do
    adb shell am force-stop "$app"
    if [ "$how" = link-load ]; then adb shell am start -W -a android.intent.action.VIEW -d dorkroom:///shoot/film-log/gear "$app" >/dev/null
    else adb shell am start -W -n "$app/.MainActivity" >/dev/null; fi
    sleep 2; n=$((n + 1))
  done ;;
esac
echo "$how: about $n starts, $(adb logcat -b crash -d | grep -c 'Fatal signal.*dorkroom.mobile') crashes"
bash scripts/check-crashes.sh
