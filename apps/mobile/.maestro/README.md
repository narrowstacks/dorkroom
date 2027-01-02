# Maestro flows for CI

`flows/` opens every screen. `store/` takes the store screenshots, at the sizes the stores ask for. `jobs/` does what a photographer does and checks the answers. Each job starts from cleared app data, so they run in any order. Files without a number (`make-log.yaml`, `add-frame.yaml`, `check-log.yaml`, `open.yaml`) are parts of other flows.

`scripts/drive-android.sh` and `scripts/drive-ios.sh` take `screens`, `jobs` or `store`, and set the text size and folders the jobs need.

| Flow | Proves | Systems |
| --- | --- | --- |
| 01-film-log-backup-restart | A camera, a roll and two frames typed in by hand; Back up makes its file; after the app is killed and started, camera, roll and both frames are there | both |
| 02-airplane-first-start | First start with no network: film log, print exposure, reciprocity, recipes and timer screens open, and the log survives a restart | Android; iOS runs it online |
| 03-airplane-recipes-kept | Recipes loaded once are listed after a cold start with no network, and Filters opens. Needs the network at the start | Android; iOS runs it online |
| 04-largest-text | At the largest text size the answer, the timer's buttons, the forms' commits, Back up and Settings' last film log row can be scrolled to and tapped | both |
| 10-reciprocity, 11-print-stops, 12-bigger-print, 15-lens, 16-mat | A link fills the calculator in, and the spoken answer is right | both |
| 13-timer-background | The timer still runs after 20 s in the background. Compare the two screenshots for the time | both |
| 14-metric-easel | Units survive a restart and reach the border screen | both |
| 17-first-roll | With no camera saved, New roll adds one in place and the roll form opens with it picked | both |
| android-only/20-backup-reinstall-restore | Backup saved to a folder, app data wiped, restored from that file, checked after a restart, then undone | Android |

## What CI must do around them

Largest text, before and after 04 (start the app again after the change):

    adb shell settings put system font_scale 2.0        # back: 1.0
    xcrun simctl ui "$udid" content_size accessibility-extra-extra-extra-large   # back: large

Airplane mode: `setAirplaneMode` works on Android only. The iOS Simulator uses the Mac's network and has no such switch, so 02 and 03 prove nothing about iOS offline. If 02 or 03 stops half way on Android, turn the network on again before the next flow: `adb shell cmd connectivity airplane-mode disable`.

Before flow 20: `adb shell mkdir -p /sdcard/Documents/dorkroom-ci` and empty it.

## Where a failure is likely the flow's fault

- 01, iOS: closing the share sheet. It tries `Close`, then a swipe down. If it fails, look at `backup-2-share-sheet`.
- 20: the folder and file pickers are Android's, and their words change between versions. Look at `trip-2` and `trip-4`.
- 02 and 04 on a slow runner: raise the timeouts before calling it an app bug.
- 04: an iOS alert for notifications can appear after Start; `start-timer.yaml` taps Allow when it does, and Resume if that tap paused the run.
