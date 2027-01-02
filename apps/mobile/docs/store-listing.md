# App Store listing draft

Source of truth for the App Store Connect metadata. Paste into App Store
Connect by hand (or move to EAS Metadata `store.config.json` later). Written
only from features the app has today; re-check against `CHANGELOG.md` before
each submission. Character limits are Apple's.

| Field | Limit | Draft |
| --- | --- | --- |
| Name | 30 | Dorkroom |
| Subtitle | 30 | Darkroom & film calculators |
| Keywords | 100 | `darkroom,film,photography,analog,exposure,reciprocity,enlarger,timer,light meter,developer,negative` |
| Promotional text | 170 | Exposure, reciprocity, print borders, development timers and a film log for analog photographers, plus a light meter and negative inverter. |
| Support URL | n/a | https://github.com/narrowstacks/dorkroom/discussions (the same link as the Settings Support row added in #665) |
| Privacy policy URL | n/a | https://dorkroom.art/privacy |
| Category | n/a | Photo & Video (secondary: Utilities) |

## Description

Dorkroom is a toolbox for analog photographers, in the darkroom and out in
the field.

- Light meter: meter the scene with the camera in aperture or shutter
  priority, with matrix or spot metering, and log the frame as you take it.
- Film log: track rolls, cameras, lenses and frames, with reference photos
  from the meter and, when you ask for it, where you took them. See a roll's
  frames on a map, and export them as CSV or GPX.
- Development recipes: browse film and developer combinations from the
  Dorkroom database, with agitation patterns.
- Process timer: a multi-stage countdown for develop, stop, fix, wash and
  custom steps, with saved presets. It keeps counting on the Lock Screen and
  in the Dynamic Island.
- Negative inverter: see a negative on a light table as a positive, live, or
  pick one from Photos. Film base detection, crop, rotate and flip, and
  exposure, contrast, warmth, tint and saturation adjustments.
- Border and mat cut calculators: blade readings and window sizes drawn to
  scale, with borders you can drag.
- Print exposure, resize, camera exposure, lens and reciprocity calculators.
- Safelight mode: the app in deep red on black. Not tested as safe for
  photographic paper.

Type a question such as "hp5 at 800 in dd-x" in Search to get the answer
straight away. Keep your favorite tools at the bottom of Search or in a Home
Screen widget, and start a timer or log a frame from Control Center.

Calculations run on your device, and your film log stays there unless you
export it. The app is open source.

Requires iOS 26.

## Screenshots (not captured yet)

Apple requires 1 to 10 screenshots per device class. Needed for this app
(`supportsTablet: false`, iOS 26):

- iPhone 6.9 inch: 1320 x 2868 (or 1290 x 2796, 1260 x 2736) portrait. Required.
- The 6.5 inch iPhone class is optional; Apple scales the larger set down.
- No iPad set. The first release is iPhone only, because no screen has been
  laid out or tested for iPad. iPad owners can still install it, in an iPhone
  sized window. Setting `supportsTablet` back to `true` in `app.json` makes it
  an iPad app again, and App Store Connect then also requires 13 inch iPad
  screenshots: 2064 x 2752 (or 2048 x 2732) portrait. Once an iPad version is
  on the store, Apple does not let an update remove it.

Suggested set: light meter, negative inverter, border calculator, process
timer, development recipes, film log.

## Google Play: exact alarm declaration

The Android app declares `USE_EXACT_ALARM`, so Play Console asks for a
declaration (App content, Exact alarm permission) before a release can go out.
Answer that the app has an alarm or timer feature, and use this text where it
asks for a reason:

> Dorkroom includes a darkroom process timer. People start a run of timed
> stages (develop, stop, fix, wash), put the phone down locked, and must be
> told the second a stage ends or the film has to be agitated. A late alert
> ruins the film, which cannot be developed again. Every alarm belongs to a run
> the person started, and is cancelled when they pause or reset it.

The Process Timer also has to be easy to find in the Play description, so keep
it in the first lines there. If the declaration is refused, delete
`USE_EXACT_ALARM` and the `android:maxSdkVersion` below it in
`modules/dorkroom-system/android/src/main/AndroidManifest.xml`. The timer screen
then asks people to allow alarms themselves, and nothing else changes.
