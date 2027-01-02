# Mobile: accessibility audit

- The `ios-accessibility` and `android-accessibility` jobs of
  `.github/workflows/mobile-screens.yml` open every screen of the built app by
  its link and run the system's own checks: `performAccessibilityAudit` (XCTest)
  on iOS, Google's Accessibility Test Framework (the engine of Accessibility
  Scanner) on Android. They run at the default text size and at the largest one
  (font scale 2.0 on Android), and scroll each screen up to six times.
- Everything is in `apps/mobile/scripts/accessibility/`, outside the app: its own
  Xcode project, its own Gradle build, and `report.ts`. Neither system's prebuild
  nor autolinking reads that folder.
- The screens are those of `.maestro/flows/every-screen.yaml`, then those of
  `extra-screens.txt` once `.maestro/seed-film-log.yaml` has saved a camera, a
  roll and a frame. A new screen belongs in one of the two lists.
- In the job log, `grep A11Y`: `issue`, `note` (Android INFO, does not fail),
  `incomplete`, `count` per screen and `total`. An issue or an incomplete screen
  fails the job. Screens with either are printed as captures; all are in the
  `accessibility-*` artifacts.
- On iOS, "potentially inaccessible text" with no element comes from reading the
  picture, and a line cut by the screen's edge or seen through the tab bar sets
  it off. The audit then scrolls a little and looks again: an issue if it stays,
  a `note` if it goes.
- `allowlist.txt` is for findings where the tool is wrong, each with a reason.
  Fix the app first.
- A pass is not proof. Android has no check for clipped text, so look at its
  captures at the largest size. iOS runs only the clipped text, hit region,
  description and element detection checks at the largest size. Not opened: the
  roll map, most sheets, the photo viewer and a running timer. Neither tool
  judges reading order or whether a label makes sense; that takes VoiceOver and
  TalkBack by hand.
