# Store listings

The text to paste into App Store Connect and Play Console, written only from
what the app does today. Re-check it against `CHANGELOG.md` before each release.
`store-listing.test.ts` checks the lengths, and that neither store's text names
the other's system. The privacy answers for both stores are in
[`app-privacy.md`](app-privacy.md), and the steps only the owner can take are in
[`submission-checklist.md`](submission-checklist.md).

## App Store

Name, at most 30 characters:

```text app-store-name 30
Dorkroom
```

Subtitle, at most 30:

```text app-store-subtitle 30
Darkroom & film calculators
```

Promotional text, at most 170:

```text app-store-promotional 170
Exposure, reciprocity, print borders, development timers and a film log for analog photographers, plus a light meter and negative inverter.
```

Keywords, at most 100:

```text app-store-keywords 100
darkroom,film,photography,analog,exposure,reciprocity,enlarger,timer,light meter,developer,negative
```

Description, at most 4000:

```text app-store-description 4000
Dorkroom is a toolbox for analog photographers, in the darkroom and out in the field.

Light meter: meter the scene with the camera in aperture or shutter priority, with matrix or spot metering, and log the frame as you take it.

Film log: track rolls, cameras, lenses and frames, with reference photos from the meter and, when you ask for it, where you took them. See a roll's frames on a map, and export them as CSV or GPX. Back up the whole log to one file and restore it on another phone.

Development recipes: browse film and developer combinations from the Dorkroom database.

Process timer: a multi-stage countdown for develop, stop, fix, wash and custom steps, with agitation cues and saved presets. It keeps counting on the Lock Screen and in the Dynamic Island.

Negative inverter: see a negative on a light table as a positive, live, or pick one from Photos. Film base detection, crop, rotate and flip, and exposure, contrast, warmth, tint and saturation adjustments.

Border and mat cut calculators: blade readings and window sizes drawn to scale, with borders you can drag.

Print exposure, resize, camera exposure, lens and reciprocity calculators.

Safelight mode: the app in deep red on black. Not tested as safe for photographic paper.

Type a question such as "hp5 at 800 in dd-x" in Search to get the answer straight away. Keep your favorite tools at the bottom of Search or in a Home Screen widget, and start a timer or log a frame from Control Center.

Calculations run on your device, and your film log stays there unless you export, back up or share it. There is no account. The app is open source.

Requires iOS 26.
```

| Field | Value |
| --- | --- |
| Support URL | `https://github.com/narrowstacks/dorkroom/discussions` |
| Marketing URL | `https://dorkroom.art` |
| Privacy Policy URL | `https://dorkroom.art/privacy` |
| Category | Photo & Video (secondary: Utilities) |
| Copyright | `2026 Aaron F. Anderson` |

Notes for App Review:

```text app-store-review-notes 4000
No account or sign-in is needed. Every screen is open from the first launch.

Light meter (Shoot, Meter): point the camera at any scene. The reading comes from the exposure time and ISO of the camera's own auto-exposure. It needs a real device; a simulator has no camera.

Negative inverter (Develop, Inverter): it works on any photo. A photo of a film negative lit from behind shows it best.

Process Timer (Develop, Process Timer): start a run, then lock the phone to see the Live Activity. Notifications are scheduled on the device; there is no push service.

Location is asked for only when someone taps Add location on a frame in the Film Log. It is saved on the device and used only to show where that frame was taken.

The microphone is never used. The usage text is there because a library the app includes refers to the microphone API.

The app is open source: https://github.com/narrowstacks/dorkroom
```

### App Store screenshots

One to ten for each device class. This app needs one class:

- iPhone 6.9 inch, portrait: 1320 x 2868, 1290 x 2796 or 1260 x 2736. Required.
- Apple scales that set down for smaller iPhones.
- No iPad set. The first release is iPhone only, because no screen has been laid
  out or tested for iPad. iPad owners can still install it, in an iPhone sized
  window. Setting `supportsTablet` back to `true` in `app.json` makes it an iPad
  app again, and App Store Connect then also requires 13 inch iPad screenshots:
  2064 x 2752 or 2048 x 2732. Once an iPad version is on the store, Apple does
  not let an update remove it.

Suggested set: light meter, negative inverter, border calculator, process timer,
development recipes, film log.

## Google Play

App name, at most 30 characters:

```text play-name 30
Dorkroom
```

Short description, at most 80:

```text play-short 80
Darkroom timer, light meter, film log and calculators for film photographers
```

Full description, at most 4000. The Process Timer comes first because the exact
alarm declaration rests on it being a main feature:

```text play-description 4000
Dorkroom is a toolbox for film photographers, in the darkroom and out in the field.

Process timer: a multi-stage countdown for develop, stop, fix, wash and custom steps, with agitation cues and saved presets. It alerts you on time with the phone locked, and a notification shows the stage, the time left, and buttons to pause or skip.

Light meter: meter the scene with the camera in aperture or shutter priority, and log the frame as you take it. Matrix metering, and spot metering where the camera supports it.

Film log: track rolls, cameras, lenses and frames, with reference photos from the meter and, when you ask for it, where you took them. See how a roll's frames lie from each other on a plot drawn on your phone, open one in your map app, and export them as CSV or GPX. Back up the whole log to one file and restore it on another phone.

Development recipes: browse film and developer combinations from the Dorkroom database.

Negative inverter: see a negative on a light table as a positive, live, or pick a photo of one. Film base detection, crop, rotate and flip, and exposure, contrast, warmth, tint and saturation adjustments. Live view needs Android 9 or later, and saving to your gallery Android 10 or later.

Border and mat cut calculators: blade readings and window sizes drawn to scale, with borders you can drag.

Print exposure, resize, camera exposure, lens and reciprocity calculators.

Safelight mode: the app in deep red on black. Not tested as safe for photographic paper.

Type a question such as "hp5 at 800 in dd-x" in Search to get the answer straight away. Add widgets for the roll in your camera, your last answers, the timer and your favorite tools, and Quick Settings tiles for the light meter, Safelight mode, logging a frame and your last timer.

Calculations run on your device, and your film log stays there unless you export, back up or share it. There is no account. The app is open source.
```

| Field | Value |
| --- | --- |
| App or game | App |
| Category | Photography |
| Website | `https://dorkroom.art` |
| Privacy policy | `https://dorkroom.art/privacy` |
| App icon | `store/play/icon.png` (512 x 512) |
| Feature graphic | `store/play/feature-graphic.png` (1024 x 500) |

Phone screenshots: 2 to 8, PNG or JPEG without transparency, each side 320 to
3840 pixels, the long side at most 2.3 times the short one. Take them on Android:
an iOS screenshot here is a reason for rejection.

### Permissions in the Android app

What the built app holds once every library's manifest is merged. The list is
`scripts/store-rules.json`; the `store-rules` job in
`.github/workflows/mobile-screens.yml` fails when a build holds any other.

| Permission | Used for |
| --- | --- |
| `CAMERA` | Light meter and negative inverter |
| `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` | "Add location" on a frame, one reading while the app is open. Needs a declaration, below |
| `POST_NOTIFICATIONS` | Process Timer alerts |
| `USE_EXACT_ALARM` (Android 13 and later), `SCHEDULE_EXACT_ALARM` (up to 12L) | Process Timer alerts on time. Needs a declaration, below |
| `RECEIVE_BOOT_COMPLETED` | Sets a running timer's alerts again after a restart |
| `POST_PROMOTED_NOTIFICATIONS` | The running timer as a live update on Android 16 |
| `VIBRATE` | Timer alerts and touch feedback |
| `WAKE_LOCK` | Comes with a library, most likely the audio player; asks nothing of the person |
| `MODIFY_AUDIO_SETTINGS` | Timer beeps, through `expo-audio` |
| `INTERNET`, `ACCESS_NETWORK_STATE` | Downloading the film, developer and recipe lists; image loading checks for a connection |
| `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | AndroidX's own guard for receivers inside the app; not a system permission |

There is no foreground service, no full-screen intent, no advertising ID and no
photo, video, storage or microphone permission, so those declarations do not
apply. Photos come from the system photo picker.

### Exact alarm declaration

The app declares `USE_EXACT_ALARM`, so Play Console asks about it (App content,
Exact alarm permission). Answer that the app has an alarm or timer feature, and
use this text where it asks for a reason:

```text play-exact-alarm 500
Dorkroom includes a darkroom process timer. People start a run of timed stages (develop, stop, fix, wash), put the phone down locked, and must be told the second a stage ends or the film has to be agitated. A late alert ruins the film, which cannot be developed again. Every alarm belongs to a run the person started, and is cancelled when they pause or reset it.
```

If the declaration is refused, delete `USE_EXACT_ALARM` and the
`android:maxSdkVersion` below it in
`modules/dorkroom-system/android/src/main/AndroidManifest.xml`. The timer screen
then asks people to allow alarms themselves, and nothing else changes.

### Location declaration

From 27 January 2027 Google acts against apps that hold `ACCESS_FINE_LOCATION`
without a declaration (App content, Location permissions). The app reads the
location in the foreground only. Where it asks which feature needs precise
location, and why approximate location is not enough:

```text play-location 500
In the Film Log, a photographer can tap Add location on a frame to record where it was taken. The app takes one reading, only then and only while open, and keeps it on the phone. Frames of one roll are often taken a few streets apart, and the GPX export is used to geotag scans. Approximate location covers several square kilometers, so every frame would get the same wrong place. People who allow only approximate location can still use the feature.
```

Where it asks why the location button is not enough: the button exists only on
Android 17, and the app targets Android 16 and runs on Android 8 and later. When
the target rises to API level 37 (Google's date for that is August 2027), the
button becomes the rule for a one-time reading like this one, so plan that
change with it. If the declaration is refused, add
`android.permission.ACCESS_FINE_LOCATION` to `android.blockedPermissions` in
`app.json`; frames then get an approximate place.
