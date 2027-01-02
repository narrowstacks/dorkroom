#!/usr/bin/env bash
# Starts the app from cold again and again and fails if one start crashes.
# A race between threads while the app starts shows once in a few hundred
# starts, so the other flows can miss it. Usage: launch-android.sh [COUNT]
set -uo pipefail
cd "$(dirname "$0")/.."
count="${1:-300}"
app=art.dorkroom.mobile
adb install -r android/app/build/outputs/apk/release/app-release.apk || exit 1
adb shell settings put global hide_error_dialogs 1
adb logcat -G 16M
adb logcat -b all -c
gone=0
for i in $(seq "$count"); do
  adb shell am force-stop "$app"
  adb shell am start -W -n "$app/.MainActivity" >/dev/null
  sleep 2
  if [ -z "$(adb shell pidof "$app")" ]; then
    gone=$((gone + 1))
    echo "start $i: the app is gone"
  fi
done
echo "$count cold starts, $gone ended by themselves"
bash scripts/check-crashes.sh && [ "$gone" = 0 ]
