# Mobile: timer alerts, widgets and tiles on Android

All in `modules/dorkroom-system` (Kotlin, Android only, framework APIs only).
`expo-notifications` and `expo-widgets` are excluded from Android autolinking in
`package.json`; the expo-notifications config plugin stays, because it copies the
cue sounds into `res/raw`. Nothing here has been checked on a device unless a
line says so.

- **The timer store owns the run while JavaScript runs; Android keeps a copy.**
  JS pushes the whole run (stages, cues, position) on start, pause, skip and
  reset, never on a tick (`android-run.ts`, `android-run-controller.ts`). Kotlin
  (`TimerRunner.kt`) keeps it in `noBackupFilesDir/dorkroom/timer.json` and works
  alarms, notification and widget out from it with no JavaScript.
- **Revisions decide who wins.** Every change raises `rev`. A notification button
  changes the native copy first, then sends `onTimerChanged`. A push made against
  an older `rev` is refused and JS takes over the native run, so a Pause pressed
  while JS was suspended is never overwritten.
- At launch the stored run is put back in the store, so a run survives the
  process being killed. A finished one is shown for 30 minutes, then dropped.
- **One alarm at a time**, the next cue, with `setAlarmClock`; each alarm sets the
  next. `setExactAndAllowWhileIdle` is rationed in Doze and agitation every 30 s
  would use the ration up. The cost is an alarm icon in the status bar.
- Permission: `USE_EXACT_ALARM` from Android 13, `SCHEDULE_EXACT_ALARM` up to 12.
  Play wants a declaration (`apps/mobile/docs/store-listing.md`). Without the
  permission alarms are inexact and the timer screen says so (`AlertsNote`).
- Alarms are lost on reboot, on an app update and on force stop. `TimerReceiver`
  sets them again for the first two; nothing can for a force stop. After a
  reboot they start once the phone has been unlocked, because the run is in
  credential-protected storage. Cues missed by too long are dropped, not played.
- Channels: one per sound, since a channel's sound, importance and vibration
  cannot be changed after it exists. To change one, use a new channel id.
  Alerts use alarm volume, so they sound in silent mode, and the "Timer sounds
  in silent mode" setting is not shown. The running notification is silent,
  counts down with the system chronometer and asks to be a live update on
  Android 16. No foreground service.
- Widgets are `RemoteViews`. JS pushes the props the iOS widgets use
  (`src/lib/widgets/*-props.ts`), so notes, places and photo names never reach
  them; the timer widget reads the native run. The names, tool icons and colours
  in Kotlin and XML are checked by `android-system.test.ts`. Icons come from
  `scripts/generate-icons.mjs`; rerun it after adding a tool.
- Tiles: Light meter, Safelight, Log a frame, Start last timer. Safelight writes
  the same two keys as the iOS control, through `DorkroomShared`, which on
  Android is SharedPreferences. Opening Quick Settings does not pause the app, so
  the store reads the keys again on the `focus` app state event.
- Permissions: the ones libraries add and the app never uses are listed in
  `android.blockedPermissions`, and `expo-audio` has background playback turned
  off, which also drops its service. `plugins/with-android-foreground-only`
  drops `expo-location`'s. Saving a photo needs no permission. A new permission
  also goes in `apps/mobile/scripts/store-rules.json` with its reason, or CI
  fails.
- `expo-application` and `expo-media-library` are not linked on Android: nothing
  imports them there, and they bring a proprietary Google library and media
  permissions.
