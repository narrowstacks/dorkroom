# Mobile: how Android differs

One Expo app serves both systems. iOS keeps its look; Android has the same dark
design with Material habits. Nothing here has a light mode either.

- The pattern is a pair: `foo.tsx` is iOS and `foo.android.tsx` is Android, with
  the same exports (shared props in `foo-props.ts`). Metro picks the Android one.
  `tsc` and vitest resolve only the base file, so a call that type-checks can
  still be missing from the Android twin: change both together. Tests read the
  Android source of hub tiles and frame rows for the parts users rely on.
- Symbols: always `AppSymbol` with a name from `src/theme/symbols.ts`, never
  `SymbolView`, which draws nothing on Android for an SF name. A new symbol needs
  its Material name and glyph code there; `symbols.test.ts` checks the code
  against the installed `expo-symbols`.
- Arrows are `RowChevron`, `PickerChevron` or an `AppSymbol`, never a text glyph
  such as `›`. The film log is an open book (`book`) on both systems, in widgets,
  tiles and controls too; never a film strip or canister.
- Gradients: a negative position is rejected and the gradient falls back to the
  middle of the view. The backdrop has its own ellipse in
  `glow-ellipse.android.ts`.
- A minimum width goes on a `View` around a `Text`, not on the `Text`. A first
  layout at width 0 measures the text one letter to a line, and Yoga can keep
  that height when the final width equals the minimum.
- Sliders: always `AppSlider`. `SeekBar` pads its track by 16dp and multiplies
  the track tint into an already faint drawable (`slider-look.android.ts`).
- Insets: content is edge to edge and nothing is inset for you. A transparent
  header does not push content down, so `Screen` and `TabBarScrollView` start
  below it. Each tab has its own `TabFrame`, which holds the running timer bar
  above the tab bar.
- Single-line `TextInput`s take `SINGLE_LINE_INPUT` from
  `src/theme/single-line-input.ts`. iOS needs `lineHeight: 0`; on Android that
  draws no text at all, so a filled field looks empty.
- Modals: wrap the content in `ModalRoot`, which also supplies what gestures, the
  keyboard and safelight need in a second window, and use `useModalDismissed`
  for work that waits for a sheet to be gone (React Native's `onDismiss` is
  iOS only).
- Keyboard: `react-native-keyboard-controller` on Android only
  (`react-native.config.js` leaves it out of iOS). Read the keyboard through
  `useKeyboardHeightValue` and `src/lib/keyboard-events.ts`.
- Menus: a header's menu or a long press opens `MenuSheet`. Native menus are not
  used because safelight mode cannot tint their window. An action runs after the
  sheet has closed. `film-log-header-items` and `roll-header-items` have an
  Android twin, so **a new menu item goes in both files**.
- Safelight: `mixBlendMode` needs API 29. Below that, `MultiplyFill` uses the
  local module `modules/dorkroom-safelight`. A `SurfaceView` (the default camera
  preview) is drawn outside the window and is not tinted; use a texture view.
- Roll map: there is no map key and no map service. `FrameMap` draws the
  frames to scale on the phone and fetches nothing. Coordinates leave only
  when the user taps "Open in Maps", which sends a `geo:` link to the map app.
  `expo-maps` is not linked on Android (`expo.autolinking` in `package.json`).
- Text that names a system part comes from a module with an Android twin, such as
  `src/lib/platform-copy.ts` or `LIBRARY_NAME` in `src/lib/save-to-library.ts`.
- `patches/react-native-screens@4.26.2.patch` is the C++ part of
  react-native-screens 4.28.0. Without it two threads can each create the
  listener for removed screens at a cold start, which can crash Android a moment
  after opening. CI saw one such crash (SIGSEGV on `mqt_v_js`) and could not
  repeat it in about 2,400 starts, so the cause is a match, not a proof. Expo
  SDK 57 pins 4.26.2: drop the patch when the SDK brings 4.28 or later.
- Every Android job in `mobile-screens.yml` fails if the app crashed, and prints
  the native backtrace (`check-crashes.sh`). `android-launches` opens the app
  300 times.
