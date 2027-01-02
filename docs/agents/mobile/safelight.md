# Mobile: Safelight mode

The label is "Safelight mode". Never write or imply "paper safe": it has not
been tested as safe for paper, and red light is not safe for film or colour
paper.

- The guarantee is a full-window red `mixBlendMode: 'multiply'` overlay, the last
  child of the app root (`SafelightRoot`), which zeroes green and blue on
  everything in the window. The look is the palette (`src/theme/safelight.ts`):
  only the red channel survives, so a colour's brightness is its R value (teal
  vanishes). Tests enforce 4.5:1 for
  every text level on every surface, in both modes (`contrast.test.ts`), and 3:1
  for chevrons and outlines; raise a token rather than lower a bar.
- The `vars()` rule: `SafelightRoot` passes a NativeWind `vars()` style on every
  render (`NORMAL_VARS` or `SAFELIGHT_VARS`, never `null`).
  react-native-css-interop remounts a component the first time a `vars()` style
  appears on it, so applying it only under the mode would remount the whole app
  and reset forms, scroll positions and the timer editor. `GlassCard` likewise
  keeps one wrapper type in both modes (`glassEffectStyle="none"`).
- New components: use the semantic classes (`bg-surface`, `border-line`,
  `border-edge*`, `text-ink-*`, `bg-selected`, ...), never raw `bg-white/..`. A
  hue from a hook is `rgb(...)` under the mode, so never append hex alpha
  (`${hue}33`); use `withAlpha`. Direction (push/pull, hot/cold) never rests on
  colour alone, and error text carries an "Error:" prefix, because under the mode
  every hue is the same red. Text inputs set `keyboardAppearance="dark"`.
- A placeholder, icon tint or style object can't take a class: use
  `useDimInk(INK.hint | INK.icon | INK.chevron)` (`src/theme/ink.ts`), never a
  grey by hand. Destructive and error text is `text-danger`.
- A React Native `Modal` is a separate window the root overlay cannot reach: wrap
  its content in `SafelightRoot`. In a transparent modal pass `overlay={false}`
  and put `<SafelightOverlay />` inside the painted panel (with
  `overflow: 'hidden'` and `isolation: 'isolate'` while the mode is on); a
  full-window overlay over transparent pixels is plain red.
- The system photo picker goes through `gatePhotoPicker`, and opens only from the
  gate sheet's `onDismiss`, never the press handler: expo-image-picker presents
  from the top-most controller, so a picker opened while the sheet is up is torn
  down with it.
- The status bar is hidden under the mode, not dimmed. `app.json` sets
  `UIViewControllerBasedStatusBarAppearance` true (only there), so React
  Native's imperative `StatusBar` and `expo-status-bar` log an error: never add
  one. In a dev-client build iOS asks the root view controller, and
  expo-dev-launcher's controller sits between it and the stack, so
  `plugins/with-ios-status-bar-forwarding` makes the root forward status bar and
  home indicator queries. Both need a native build; unchecked on a device.
- Not covered: the launch screen, notifications, the keyboard, system sheets
  (`Alert`, `ActionSheetIOS`, `Share`, the photo picker), native `UIMenu`s, and
  widgets. Photos and camera previews become full-brightness red. Apple Maps
  cannot be dimmed, so the roll map is replaced by a notice under the mode.
- The mode is mirrored into the App Group (`safelightOn`, `safelightChangedAt`
  ms) for the Control Center toggle, which writes it in the extension with the app
  killed. Stamps never move backwards (extension `max(now, shared + 1)`, app
  `max(now, local + 1, shared + 1)`) so a press after the clock is set back still
  wins. Originating writes write the stamp first; an adopt writes the value
  first; reversing either order lets a crash or a press be overwritten. The
  store reconciles at import, on every `active`, and before each `setSafelight`.
  One race is accepted: UserDefaults has no compare-and-swap.
