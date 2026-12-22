# CLAUDE.md - `@dorkroom/mobile` (iOS app)

The native iOS app (Expo / React Native, New Architecture). It reuses
`@dorkroom/logic` and `@dorkroom/api` and renders them with a dark Liquid Glass
UI. Read the root `/CLAUDE.md` first; its rules (no `any`, published entry
points only, CalVer, toolchain) apply here. `apps/mobile/README.md` has the
build, credentials and code-sharing reference.

Whether a change needs a Metro reload, a new dev build or a standalone build,
and how to install it on a device or the Simulator, is in the **`ios-build`**
skill (`.claude/skills/ios-build/`). Read it before testing on a device.

## Before you start

- Check current docs (Context7 when connected) for Expo, Expo Router,
  NativeWind, React Native, `react-native-screens` and
  `react-native-vision-camera` before changing how they are used. Several traps
  below are pinned to specific versions (expo-router 57, react-native-screens
  4.26.2, expo-widgets 57.0.27); re-check them on an upgrade.
- The app is iOS-only, dark-only, and targets iOS 26 (`deploymentTarget` in
  both `expo-build-properties` and `app.json` `ios.deploymentTarget`, which
  expo-widgets reads for the extension; a test keeps them equal, so the Swift
  needs no availability guards).
- Path alias `@/*` maps to `src/*`. Route files in `app/` only render a screen
  from `src/screens`.
- "Simulator-verified" notes below mean exactly that. Device behaviour of the
  Live Activity, widgets, Control Center controls, the Search tab role and the
  tab bar accessory on iOS 26 is largely unverified; say so rather than assume.

## Shared code (the sharp edges)

- Metro resolves `@dorkroom/logic` / `@dorkroom/api` from each package's `src`
  (no `turbo build` needed) and picks up `.native.ts` overrides.
- `react`/`react-dom` are hard-pinned to the app's copy in `metro.config.js`;
  MMKV needs `react-native-nitro-modules` or the app segfaults on first use;
  Hermes lacks `Array.prototype.toSorted`, so `index.js` imports
  `src/polyfills/hermes-polyfills` before `expo-router/entry`. Read the README
  notes before "fixing" any of these in the resolver.
- Calculator math belongs in `@dorkroom/logic`, never in a screen. Scrub bounds
  and defaults come from the logic package's validator constants, never a copy.

## Tools, routes and links

- `TOOLS` in `src/lib/tools.ts` is the tool manifest; `route`, `PHASES` and the
  hub order derive from it, so never write a route by hand. Its native half,
  `TOOL_SCREENS` (`src/lib/tool-screens.ts`), is split out because screens
  cannot load under vitest. Adding a single-screen tool: the screen in
  `src/screens/`, a `TOOLS` entry (`kind: 'screen'`, in hub order), a
  `TOOL_SCREENS` entry, and a `toolId` on its `Readout` only if it is
  answer-first and `persistsInputs`. `tool-manifest.test.ts` fails if a route,
  phase table, quick action or App Intent disagrees with the manifest.
- Only an answer-first tool that restores its inputs records a "last result"
  for its hub tile and widget: a tool that resets when reopened would show a
  tile that contradicts it.
- Phase stacks (`PhaseStack`) put section screens flat in the phase stack, no
  nested Stack, so a push always has the hub to go back to and there is one
  header. Each layout exports `unstable_settings = { initialRouteName: 'index' }`
  so a deep link builds the hub under the tool. On the tabs layout,
  `initialRouteName` only affects deep-link state; `NativeTabs` ignores it.
- Settings (and Edit favorites) are ordinary screens pushed in the Search tab's
  `(home)` stack, never modals: a link arriving while a modal is open would push
  the tool inside it.
- Quick actions (`app.json`), App Intents, Control Center controls, widgets and
  old shares carry fixed paths, some pre-phase (`/more/meter`, `/film-log`).
  They cannot change without a native build, so keep `resolveLegacyPath`
  (`src/lib/deep-link.ts`) mapping them rather than repointing the sources.
- `redirectSystemPath` (`app/+native-intent.ts`) receives the full URL
  (`dorkroom://meter`, host as the first path segment). Rewrite only the app's
  own scheme; `https://` and `exp+dorkroom://` pass through. Quick actions
  bypass this hook (the router calls `router.navigate` itself), so they are
  resolved in `src/lib/quick-action-route.ts`.
- `dorkroom://search?q=` (Ask Dorkroom) is an event in
  `src/lib/home/search-link-store.ts`, not route params, so the same query twice
  applies twice. Only the first `redirectSystemPath({ initial: true })` call of a
  session may record one: expo-router re-runs the hook on re-renders and
  expo-linking overwrites the initial URL on each warm open, so a later
  "initial" call can carry a stale URL. Mark an event consumed in a commit
  effect, not during render (a tab can render at transition priority and
  discard it). Do not add `router.dismissTo('/')` for it: it drops kept params
  such as `ref`; the linking action already pops Settings.
- Warm links into a tab that is not on screen go in two steps
  (`handOffWarmLink`, `src/lib/link-handoff.ts`): `redirectSystemPath` returns
  the phase hub and `useLinkHandoff` opens the target once the hub is current.
  Navigating straight to a tool in a hidden tab pops screens while the tab is
  being selected and the native stack draws the wrong header over the right
  screen (JS state correct, native view stale). Cold links skip this.
- In-app jumps between tools (next-step rows, favorites, hub cards, the timer
  pill) use `openToolPath` or the same `router.navigate` with an anchor, never the
  warm-link handoff, which pushed a duplicate hub over an open Recipes.
  expo-router 57's `navigate` pushes unless the route is on top, so a second
  timer screen can sit in the Develop stack; that extra Back is accepted.
  Rejected: `dangerouslySingular` on the timer (one Back collapsed the stack to
  its hub with an unhandled `REPLACE_PARAMS`) and popping to the existing timer
  (loses the screen the user came from). `dismissTo` is unsafe across tabs.
- Calculator links: a shared hook's `overrides` apply on mount only, so the hook
  returns a key and the screen puts it on its body to re-mount when a new link
  arrives (`useLinkOverrides`). Any new calculator screen a link can open needs
  that wrapper.
- Timer links: `?exposure=` and `?start=last` are stamped with `at=<now ms>` in
  `redirectSystemPath` (`stampTimerLink`), and the newest `at` handled is kept
  at module level, because a remounted older timer screen re-runs its effect
  with stale params. An `at` over 60 s in the future is not trusted. An exposure
  link never replaces a run in progress. `start=last` starts through
  `startTimerRun`, the Start button's own path, so notifications, alerts and the
  Live Activity behave as on a press.
- A link to a deleted roll is rewritten to the film log list
  (`resolveMissingRollLink`), cold and warm.

## Native tabs and headers

- `NativeTabs` from `expo-router/unstable-native-tabs`; tab icons are SF
  Symbols. The Search trigger is `name="(home)"` with `role="search"` and keeps
  its own Icon and Label, or it shows the stock icon and "(home)" as the title
  (`tool-manifest.test.ts` pins these).
- Tab bar minimize on scroll needs both the path in `tabBarMinimizeBehavior`
  (`src/lib/tab-bar-minimize.ts`) and the list wrapped in `TabBarScrollView`:
  the prop alone does not reach a list inside a stack inside a tab (a test fails
  on one without the other). `ScrollViewMarker` exists only because
  expo-router's plugin writes `RNS_GAMMA_ENABLED=1` into the Podfile, and it
  lives in `react-native-screens/experimental`.
- A tab tap reaches JS as `tabPress` before the selection is applied to JS
  state, while the native pop or scroll-to-top has already started. Focusing a
  field during that scroll raises the keyboard and stops the scroll part-way,
  which is why `useSearchTabFocus` only focuses when Home was already selected,
  showing and at its top.
- Large titles: nothing may come before the scroll view. UIKit and
  react-native-screens find the collapsing scroll view by following subview 0
  from the screen root; any view ahead of it (a `GradientBackground` was one)
  stops the title collapsing and the content clearing the bar. Even a plain
  wrapper `View` with the `ScrollView` first was not picked up on the Simulator.
  So `Screen` returns its `ScrollView` as the root, the backdrop goes on the
  scroll view's `style` (`useBackdropStyle()`), and overlays (Home's favorites
  row) render after `Screen` as absolutely positioned siblings.
  `Stack.Toolbar placement="left" | "right"` renders no native view and is safe
  anywhere; a bottom toolbar renders `RouterToolbarHost` and must come after the
  list. A pinned `Screen header` also breaks the chain, so `PhaseStack` gives
  answer-first tools a standard title.
- Header bar items (`Stack.Toolbar placement="right"`) replace the stack's
  `headerRight`, so a screen that uses them must re-add the safelight switch as a
  `Stack.Toolbar.View` while `offersSafelightButton` says so.
- `Link` with `Link.Menu` (frame rows, hub tiles): put the VoiceOver element on a
  plain `View` around the `Link` (`accessible`, role, label,
  `onAccessibilityTap`), not on the `Pressable`. `Link.Menu` mounts its trigger
  in a `display: contents` native view whose subtree the accessibility tree
  skips, so a label on the `Pressable` reaches nobody.
- `Screen` adjusts for the keyboard only while focused and not for a keyboard it
  inherited (`useKeyboardInsetsGate`, state machine in
  `src/lib/keyboard-insets-gate.ts`). React Native's handler
  (`_keyboardWillChangeFrame` in `RCTScrollViewComponentView.mm`) runs in every
  mounted scroll view and clamps the offset at `-contentInset.top`, which is 0
  here, so unfocused screens jumped under their headers (#732). The gate tracks
  the keyboard from `keyboardWillShow`/`WillHide`, not `Keyboard.isVisible()`
  (which flips too late). Forms call `Keyboard.dismiss()` before
  `router.back()`. The real fix is a native patch (React Native PR #56189), not
  applied because it needs a carried patch; `scrollToOverflowEnabled` was tried
  and left a blank band.
- iOS 26 lets Back start anywhere on a screen. Stage screens and the roll map set
  `gestureResponseDistance: { end: 24 }` so drags work and Back starts only at
  the left edge. `fullScreenGestureEnabled: false` also killed the edge swipe.
- Dark only: `app/_layout.tsx` forces dark, `app.json` sets
  `userInterfaceStyle: "dark"`. Don't add light-mode branches. The status bar
  comes from stack screen options (`statusBarOptions` in
  `theme/stack-chrome.ts`); never add a `StatusBar` component (see Safelight).
- No in-page title heading: the tab bar or stack header already names the
  screen.

## Screens and layout

- A screen is a thin `PascalCaseScreen` that takes its state from a shared
  `@dorkroom/logic` hook and composes `<Screen>`, `Surface` and rows. Full-bleed
  screens (the Meter) skip `Screen` and offset controls by
  `HeaderHeightContext`.
- Answer-first calculators put their `Readout` in `<Screen header>` (pinned,
  visible with the keyboard up), mark the tool `answerFirst: true`, and are
  `dangerouslySingular` by tool id so re-opening brings the existing screen with
  its state. A missing result is `Readout value={null}` with the hint as
  `note`, not a separate card.
- Scrub rows: dragging right lowers the value (the ruler moves under a fixed
  indicator); VoiceOver increment still raises it. Keep the ruler cheap: the pan
  is a UI-thread worklet that tells JS only when the whole-step count changes,
  one Skia canvas that never remounts, no per-tick views, no per-frame JS.
- Stage screens (Border, Mat Cut, Resize: `fixedLayout: true`): the stage rect
  reads only the collapsed panel height, so the expanded `DetentPanel` and the
  keyboard never move or resize the drawing, and the drawing must not remount on
  a detent change. Reserve any header note's line from the first render. A
  collapsed block must end on a row boundary. Keep layout maths in
  `stage-layout.ts` with a test.
- Stage gestures: keep drawings and handles out of the 32pt gutter; one axis per
  gesture (`activeOffset`/`failOffset`) so it never fights the panel or a scrub
  row; one drag at a time (`useActiveDrag`); stable callbacks with position
  tables as shared values rewritten only between drags (a rebuild mid-drag
  breaks it); count travel from the touch-down `absoluteX/Y` recorded in
  `.onBegin`, because iOS resets a pan's translation when it activates; compare
  against what the drag last wrote, not the rendered value. The drawing is one
  accessible element whose label carries everything a sighted user reads, and
  every value stays editable in the panel. In the Border model a positive
  horizontal offset moves the print left, so a right drag lowers it.
- Bottom surfaces: `BottomSheet` (one detent, dark scrim) for short pickers and
  forms; `DetentSheet` (two detents, page stays visible) for forms over live
  content like the Meter; `DetentPanel` for in-screen stage controls.
  A sheet uses the window's insets, because a tab's include the tab bar and left
  a gap under the content. `BottomSheet` passes them through
  `SafeAreaInsetsContext`: a `SafeAreaProvider` inside its `Modal` hid every
  sheet after the first from VoiceOver.
  `BottomSheet` limits its panel to what the keyboard and status bar leave, so a
  list inside it needs no keyboard maths of its own: a direct child list shrinks
  to fit, and a wrapper `View` around one needs `shrink`. A form goes in
  `FormSheetBody`, which also scrolls the focused field into view.
- `DetentSheet` latch contract (`sheet-latch.ts`): an opening ends in at most one
  of `onClose` or an accepted `onCommit`. `onCommit` returns `false` to refuse
  and keep the sheet open; anything else spends it, and the parent must then
  hide or unmount it.
- Sheet headers: set text with a font-scale cap (`CHROME_MAX_FONT_SCALE`, 1.3) and
  no Tailwind line height. A Tailwind line height is not held to the cap and made
  headers several times their text's height at the largest sizes.
- Home's favorites row floats over the list, and its room is a content inset
  (`Screen`'s `contentBottomInset`, applied as `contentInset` and
  `scrollIndicatorInsets`), not a spacer in the content. React Native's keyboard
  handler sets both insets to the larger of the keyboard overlap and
  `props.contentInset` and restores them on hide, while a `contentInset` prop
  change overwrites the keyboard's inset, so the room must not change while
  Home's keyboard is up (Home keeps the last measured height). A spacer was tried
  and wiped the keyboard's indicator inset and left results under the row. The
  row is unmounted while Home's own keyboard is up. Back from a favorite goes to
  the tool's phase hub by design: tools have routes only in their phase stacks.
- Display strings bind counts and " · " separators with no-break spaces
  (`frameCountDisplay`, `joinFacts`); every accessibility label built from one
  goes through `spokenText` so VoiceOver never gets them.

## Styling

- NativeWind v4 with **Tailwind v3** syntax (not the web app's v4). The
  `postinstall` script `scripts/link-nativewind-tailwind.mjs` symlinks v3 into
  NativeWind; it also runs as `eas-build-post-install` so remote builds get the
  same link.
- NativeWind ignores `Pressable` style callbacks (`style={({ pressed }) => ...}`
  becomes `{}`): use a plain style object and `active:` classes. A test enforces
  it.
- Phase hues (`theme/accents.ts`): yellow Shoot, teal Develop, rose Print; neutral
  white with the brand rose commit on Home and Settings. Take colours from the
  theme hooks (`usePhaseHue`, `useCommitStyle`, `useSelectionTint`,
  `useAccentColor`, ...), never `ACCENT[...]` or `DIRECTION_COLOR` directly,
  because the hooks are where Safelight is applied. Commit fills use dark ink:
  the hues are light and white text fails 4.5:1. Never write `bg-rose-600` for a
  commit; use `Button variant="commit"` / `CommitButton`.
- Surfaces: glass only for chrome and for controls floating over media or
  scrolling content (header items, tab bar, sheet chrome, Meter pills, the stage
  `DetentPanel`, Home's favorites row, the Inverter's editor). Content sits on the
  flat `Surface`; a `GlassCard` in the content layer is a review flag.
  `GlassCard`'s Liquid Glass capability check runs once at import, never per
  render. Repeated items are rows in one group: `InsetGroup` for a few rows,
  `groupRowClassName(index, count)` on `FlatList` rows, where an `InsetGroup`
  would defeat virtualization.
- Buttons: one system, `Button` (`commit`, `secondary`, `plain`, `tinted`,
  `destructive`). At most one commit per screen; `tinted` only for a roll's one
  next step. A hand-rolled grey `Pressable` button is a review flag. An action
  that is not the screen's main task goes in the header or its More menu.

## Safelight mode

The label is "Safelight mode". Never write or imply "paper safe": it has not
been tested as safe for paper, and red light is not safe for film or colour
paper.

- The guarantee is a full-window red `mixBlendMode: 'multiply'` overlay, the last
  child of the app root (`SafelightRoot`), which zeroes green and blue on
  everything in the window. The look is the palette (`src/theme/safelight.ts`):
  only the red channel survives, so a colour's brightness is its R value (teal
  vanishes). Tests enforce 4.5:1 for primary and secondary text.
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

## Persistence and the film log

- Storage is synchronous MMKV. Shared calculators persist through
  `PersistenceStorageProvider` with `calculatorStorage` (`src/lib/mmkv-storage.ts`,
  the `dorkroom-mobile` instance). Other shared hooks use
  `globalThis.localStorage`, an MMKV shim installed in `app/_layout.tsx` by
  `installLocalStorage()`. That call must stay first, before anything reads
  persisted state, and the instance id must not change, or saved state is lost.
  The exposure, reciprocity and resize screens use string-state hooks that do not
  persist (#427 tracks unifying them).
- Mobile-only stores use `createMMKV({ id })` with a named id. Pull defaults from
  `@dorkroom/logic` constants and guard reads with `Number.isFinite`.
- A frame never stores an ISO: the roll's EI is its ISO. A logged reading's ISO is
  shown, not saved.
- The film log is user data with no server copy, so a parse failure must
  degrade, never throw. Records are parsed one by one with Zod
  (`stored-collection.ts`): a bad one is skipped and quarantined on the next
  write. The types are `z.infer` of `src/schemas/film-log.schema.ts`; add a field
  to the schema only, because Zod strips unlisted keys and a field on a
  hand-written type is erased on the next read.
- Film log schema changes are additive and optional, with a hydration test that
  proves old data parses unchanged. Never add a value to an existing enum: an
  older build would fail and quarantine that record. (That is why the roll
  lifecycle maps In camera / Shot / Developed onto `active` / `finished` /
  `developed` and "Printing" is not a status.) Give a new sub-object
  `.optional().catch(undefined)` so a malformed one costs only itself. An older
  build strips unknown fields on its next write to that whole collection; that is
  the accepted cost.
- Stored sub-objects that may gain keys (`FilmRoll.development`,
  `Shot.location`) are `z.looseObject` with per-field `.catch(undefined)`. Their
  stored types have an index signature, so build them through the strict field
  types (`RollDevelopmentFields`, `ShotLocationFields`) so a misspelled key does
  not compile.
- Roll status changes go through `film-log-storage.ts` (`markRollShot`,
  `markRollDevelopedByHand`, `markRollDeveloped`; only the last replaces a
  development record) and return whether anything changed. The roll form writes
  status fields only when its status control changed, and never `finishedAt` or
  `development` from its own copy, so a form left open cannot undo a change made
  from another tab. No status change deletes a development record.
- Gear: `lensesForCamera` (`src/lib/camera-lenses.ts`) is the only rule for which
  lenses a frame may use; every frame lens name goes through `frameLensName`; every
  camera name through `cameraDisplayName`. A fixed lens is not a saved `Lens`: the
  frame stores a `fixedLensName` snapshot (not `lensName`, because the JSON export
  already writes a derived `lensName` that an import must not read back). Brands
  are stored as display text, never ids. The gear picker's `Add "..."` writes
  nothing until the form saves, so Cancel leaves nothing behind. Catalog aliases
  are mount names, never a lens line that spans mounts, and no bare "M39" (it is
  two mounts).
- Server data uses TanStack Query persisted to MMKV. `gcTime` equals the
  persister's `QUERY_CACHE_MAX_AGE`; change both or cached queries are collected
  from under the cache.
- `@dorkroom/logic`'s `searchHome` cannot see the film log (mobile-only MMKV), so
  Home searches it separately (`matchFilmLog`).
- Modules that subscribe at load and keep state across Fast Refresh park it on
  `globalThis` (`__dorkroomDevelopmentSession`, `__dorkroomWidgets`, the Live
  Activity controller) so a refresh does not add a second subscription.

## Privacy and location

- Location is foreground ("when in use") only, asked the first time the user taps
  "Add location", never at launch, never looked up when a sheet opens, never
  inherited by the next frame, never reverse geocoded (that sends coordinates to
  Apple), and never sent anywhere. The app has no film log server and no
  analytics. It leaves the device only in the user's own exports (JSON, CSV, GPX).
- Coordinates never go in route params, logs, widgets or Spotlight: the shot
  route is reachable by an outside link that could plant them. "More options..."
  hands the location to the shot form in memory (`frame-location-handoff.ts`),
  and the form ignores any `location` param.
- While a fix is pending, commits that would drop it are disabled; the 8 s
  timeout bounds the wait. VoiceOver hears "Location added", never coordinates.
  The Simulator reports a denied permission when Location Services are off, so
  services are checked first.
- `expo-location`'s plugin options write only `NSLocationWhenInUseUsageDescription`
  (the always/motion keys set `false`, no background mode);
  `app-plugin-order.test.ts` pins this.
- `expo-maps` is not in the `app.json` plugins (autolinking suffices and adds no
  Info.plist key). Pass `myLocationButtonEnabled: false` (default true, it would
  use the location permission) and `isMyLocationEnabled: false`, always pass a
  `cameraPosition` (it falls back to the user's location), and never call its
  permission functions. Importing it throws without the native module, so it is
  loaded only through `loadAppleMaps` after `requireOptionalNativeModule`.
- Map pins: expo-maps resolves a tapped marker by `MKMapItem` equality, so frames
  at one coordinate are grouped into one marker. Close calls
  `selectMarker(undefined)`, because MapKit keeps the marker selected and a
  second tap on it sends no event. The map keeps one height and never moves the
  camera after the opening fit; an earlier re-centring moved the camera away from
  the tapped pin.
- The roll page's map thumbnail is drawn, not a map view: a live map in a
  scrolling header would fetch tiles from Apple on every visit and cannot be
  dimmed.
- Sharing (CSV, GPX): the double-tap flag is cleared once `Share.share` has been
  called, never when it settles, because cancelling inside a share target
  settles neither callback. CSV is UTF-8 without a BOM and with no preamble, on
  purpose (EXIF tools want a clean header row).

## Native extensions (Live Activity, widgets, controls)

All live in the `ExpoWidgetsTarget` extension generated by `expo-widgets`
(`~57.0.27`, held below 57.0.28 only because that release was inside the 7-day
release-age gate, not for a known bug).

- Signing: the extension has its own bundle id (`art.dorkroom.mobile.widgets`) and
  both targets carry the App Group `group.art.dorkroom.mobile`, so EAS needs that
  App ID, the group registered and both IDs added to it, and a profile for each.
  No Push Notifications capability. The first build after adding these is
  interactive (see the `ios-build` skill).
- Plugin order: mods run in reverse list order. `expo-widgets` must come after
  `with-local-notifications-only` (the widgets plugin writes `aps-environment`
  regardless, and the strip must run last), and `with-widget-controls` before
  `expo-widgets` (its mods must run after the generator). `app-plugin-order.test.ts`
  pins both.
- Never add the Info.plist key `AppGroupIdentifier`: react-native-mmkv would move
  every MMKV store into the App Group and orphan the film log and all other data.
  The group comes from `ExpoWidgetsAppGroupIdentifier` (written by expo-widgets).
- The App Group bridge (`modules/dorkroom-shared`, used through
  `src/lib/shared-defaults.ts`) checks
  `containerURL(forSecurityApplicationGroupIdentifier:)` first: without the
  entitlement `UserDefaults(suiteName:)` still succeeds but returns an app-private
  store the extension never sees.
- Every native loader (Live Activity, widgets, Spotlight, shared defaults,
  location, maps) degrades to a no-op with one development warning when the
  native module is missing, so a stale dev client never crashes at startup. Keep
  that pattern for any new native module.
- **Widget layouts run in an isolated runtime.** A function marked `'widget'` is
  compiled to a string by `babel-preset-expo` and evaluated by JavaScriptCore in
  the extension: no imports, no module-scope constants or helpers, no hooks,
  timers or clock. Declare every helper inside the function and pass colours as
  literal hex props. The tests compile the real file with the app's Babel config
  and render it with only the runtime's globals; add any new `@expo/ui` component
  or modifier to their allow-lists. After installing `expo-widgets`, restart
  Metro with `--clear`: the transform is enabled once per process, and a stale
  Metro serves the widget as a function ("cannot be cast to type String").
- Live Activity: iOS cannot update it on a schedule while the app is suspended
  (no push server), so every time is an absolute timestamp and each stage is its
  own row with a system `Text(timerInterval:)`; only the system timer text ticks.
  The payload must stay well under ActivityKit's ~4 KB (a test pins it) and the
  Lock Screen banner clips from the top past ~160pt.
- Live Activity buttons: `onPress` is never evaluated in a Live Activity. The tap
  runs a `LiveActivityIntent` in the app process that posts a notification and
  returns at once, so `plugins/with-widget-interaction-hold` holds a 5 s
  background task, and `live-activity-interaction.ts` handles the press with no
  render or debounce in the path (store, alerts, activity, then the timer
  widget's flush in a `finally`). Unverified on a suspended device; if it does
  not hold, set `SHOW_CONTROLS` to `false` in `live-activity.ts` to ship a
  display-only activity. Device cases worth checking: Pause/Resume/Skip then lock
  at once (pending notifications match), Pause+Resume within 300 ms, Skip on the
  last stage, a press after force-quit, and no "background task beyond permitted
  time" in the log.
- Tab bar accessory (timer pill): react-native-screens mounts the children twice
  (regular and inline), so all state lives in the store. It is rendered only while
  a run is active; early iOS 26 seeds crashed on a conditionally rendered
  accessory, so check quick start/reset on an iOS 26 device. It sits outside every
  `PhaseProvider`, so it takes the Develop hue explicitly.
- Home Screen widgets (`widgets[]` in `app.json`, names pinned by
  `widget-config.test.ts`): build the `Widget` objects once at module load (each
  constructor stores its layout in the App Group, so a placed widget never shows
  "No layout found"); a layout edit needs an app relaunch, not Fast Refresh.
  WidgetKit budgets reloads requested from the background, so push only when the
  key changes, never per tick. expo-widgets uses `.atEnd`, so every timeline ends
  with a keep-alive copy of its last entry a year out. The timer widget is a
  timeline of one entry per stage (widgets can change on schedule without the
  app). A `ProgressView(timerInterval:)` anywhere in a layout stopped the timer
  text animating on the Simulator, so there are none; `systemMedium` still did
  not tick there, hence the "ends 7:42 PM" line.
- Widget content: frames are counted up ("23 frames shot") because a roll has no
  capacity; do not invent one. Widgets always use the normal palette, because a
  red widget beside the wallpaper makes nothing darkroom-safe and would stay red
  after the mode is switched off from Control Center. A locked phone shows only
  the pushed fields: never place, coordinates, notes or photo names.
- Favorites widget cells are `@expo/ui` `Link`s plus one root `widgetURL`;
  per-cell links in `systemSmall` are verified on the iOS 27 Simulator only, not
  iOS 26.
- Control Center controls are hand-written Swift in
  `plugins/with-widget-controls/swift/`, because expo-widgets has no Control
  Center support and regenerates `ios/ExpoWidgetsTarget/` on every prebuild. The
  plugin patches `DorkroomControlsBundle().body` under the single
  `WidgetLiveActivity()` line of the generated `index.swift` and throws if that
  anchor is missing or repeated; after an expo-widgets upgrade update the anchor
  and the test fixture. File references go in the PBXGroup both named and pathed
  `ExpoWidgetsTarget`, because after `pod install` a second group of that name
  exists and a name-only lookup puts files at `ios/<file>` ("Build input file
  cannot be found"). `src/lib/control-kinds.ts` repeats the Swift kinds (a test
  compares them).
- An extension cannot call `UIApplication`. The link controls run
  `OpenControlLinkIntent`, compiled into both targets with
  `supportedModes = .foreground(.immediate)`, so `perform()` runs in the app and
  opens the URL there. An extension-only `OpenURLIntent` was tried: it reported
  success but never opened the app.

## Spotlight and Ask Dorkroom

- Only the on-device Core Spotlight index; never notes, places, coordinates or
  photos (`spotlight-index.test.ts` checks with fixtures that carry them).
- An item's id is the app path it opens. Both JS (`SPOTLIGHT_PATH_PREFIXES`) and
  Swift (`DorkroomSpotlight.pathPrefixes`) allow only the two prefixes plus one
  `[A-Za-z0-9_-]` segment; a test compares them, and Swift refuses anything else
  on index and on tap.
- The sync record changes only for what the index accepted, so failures retry.
  Nothing is sent in the first 3 s after start, and recipes are not sent until
  films, developers and recipes have all loaded, so a slow or failed catalog load
  never empties the index.
- Taps are handed to the app delegate's `application(_:open:options:)` by an
  app-delegate subscriber, the same path the scene delegate uses for real URLs,
  so a cold launch reads it as the initial URL. Not `UIApplication.open`, whose
  delivery while the scene connects is less certain.
- "Search in App" is deliberately off (no `CoreSpotlightContinuation`):
  expo-router 57.0.29's handler mangles `+` and `&` and loses the query on a
  cold launch. Our subscriber never handles `CSQueryContinuationActionType` (a
  test checks), so enabling it later cannot open two URLs.
- Ask Dorkroom (`AskDorkroomIntent.swift`) opens `dorkroom://search?q=` with the
  question percent-encoded to RFC 3986 unreserved characters. App Shortcut
  phrases cannot include a `String` parameter, so Siri asks for the question.
  7 of the 10 allowed App Shortcuts are used.
- Spotlight ranking on the Simulator is flaky (keyword-only matches never
  surfaced); judge it on a device.

## Components

- PascalCase exports, kebab-case files, props interface `ComponentNameProps`, an
  optional `className`.
- Keep geometry, format and layout maths in pure modules with a `*.test.ts`
  beside them; keep the `.tsx` a thin renderer.

## Quality gate (run from `apps/mobile`)

```bash
bun run test        # vitest, pure modules only
                    # (pretest builds @dorkroom/logic and @dorkroom/api first,
                    # skipped when already running under turbo)
bun run typecheck   # bun check (TypeScript 7), strict, no `any`
bun run lint        # oxlint (lint) + bun fmt --check (formatting)
```

`bun run build` here is a deliberate no-op: native builds go through Expo/EAS,
not turbo.

- Only pure modules are unit-tested; `src/test/` holds mocks for native modules
  that pure code touches incidentally (vitest maps `expo-maps` to a stand-in that
  throws). Camera, native modules, navigation, config plugins and quick actions
  are verified on a device or the Simulator, not with tests that mock native
  behaviour to manufacture coverage.
- Typecheck depends on expo-router's generated `.expo/types`. A fresh worktree
  has none (routes under-checked) and a stale checkout has old ones (false route
  errors). Run the dev server once to regenerate before trusting a route error.

## Versioning

- The mobile app versions independently from the web app: its own
  `apps/mobile/CHANGELOG.md` and its own CalVer in `apps/mobile/package.json`.
  Web changes go in the root `CHANGELOG.md`; don't mix them.
- Never apply the `eas-build` label to a PR unless you intend to trigger a build.
