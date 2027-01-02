# Mobile: native tabs and headers

- `NativeTabs` from `expo-router/unstable-native-tabs`; tab icons are SF
  Symbols on iOS and Material symbols (`md`) on Android. The Search trigger is `name="(home)"` with `role="search"` and keeps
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
  `theme/stack-chrome.ts`); never add a `StatusBar` component (see `safelight.md`).
- No in-page title heading: the tab bar or stack header already names the
  screen.
