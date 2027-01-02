# Mobile: screens and layout

- A screen is a thin `PascalCaseScreen` that takes its state from a shared
  `@dorkroom/logic` hook and composes `<Screen>`, `Surface` and rows. Full-bleed
  screens (the Meter) skip `Screen` and offset controls by
  `HeaderHeightContext`.
- Answer-first calculators put their `Readout` in `<Screen header>` (pinned,
  visible with the keyboard up), mark the tool `answerFirst: true`, and are
  `dangerouslySingular` by tool id so re-opening brings the existing screen with
  its state. A missing result is `Readout value={null}` with the hint as
  `note`, not a separate card.
- A calculator tells the screen reader its new result with `useAnnounceResult(phrase)`
  (phrases in `announce-result.ts`, timing rules in `result-announcer.ts`), passing
  `null` while the inputs are invalid, including when the hook keeps its last good
  result. It announces on iOS and Android alike, so never also put an
  `accessibilityLiveRegion` on that result: TalkBack would read it twice.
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
- Text that can be on screen while the system text size changes uses
  `ScalingText` (`src/components/scaling-text.tsx`) in place of `Text`: React
  Native 0.86 measures again in copies React does not know about, and the next
  render brings back the old sizes with the new text, clipped or blank (#761).
  The hubs, the Meter, `Button` and `Readout` use it; the cause was read from
  React Native's source and the fix has not been checked on a device yet. Other
  text can move over with an import change once it has.
