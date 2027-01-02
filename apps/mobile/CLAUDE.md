# CLAUDE.md - `@dorkroom/mobile` (iOS and Android app)

The native app (Expo / React Native, New Architecture). It reuses
`@dorkroom/logic` and `@dorkroom/api` and renders them with a dark Liquid Glass
UI on iOS and the same design without glass on Android. Read the root `/CLAUDE.md` first; its rules (no `any`, published entry
points only, CalVer, toolchain) apply here. `apps/mobile/README.md` has the
build, credentials and code-sharing reference.

Whether a change needs a Metro reload, a new dev build or a standalone build,
and how to install it on a device or the Simulator, is in the **`ios-build`**
skill (`.claude/skills/ios-build/`). Read it before testing on a device.

## Before you start

- Check the current official docs for Expo, Expo Router,
  NativeWind, React Native, `react-native-screens` and
  `react-native-vision-camera` before changing how they are used. Several traps
  here and in the detail files are pinned to specific versions (expo-router 57,
  react-native-screens 4.26.2, expo-widgets 57.0.27); re-check them on an
  upgrade.
- The app is dark-only. Android code lives in `.android.ts(x)` files beside the
  iOS ones; change both (`android.md`). iOS targets iOS 26 (`deploymentTarget` in
  both `expo-build-properties` and `app.json` `ios.deploymentTarget`, which
  expo-widgets reads for the extension; a test keeps them equal, so the Swift
  needs no availability guards).
- Path alias `@/*` maps to `src/*`. Route files in `app/` only render a screen
  from `src/screens`.
- "Simulator-verified" notes mean exactly that. Device behaviour of the
  Live Activity, widgets, Control Center controls, the Search tab role and the
  tab bar accessory on iOS 26 is largely unverified; say so rather than assume.

## Detail files

Read the matching file in `docs/agents/mobile/` (from the repo root) before you
start; the traps are recorded there, not here.

| File | Read it when |
| --- | --- |
| `android.md` | touching anything that has an `.android` twin, or a symbol, modal, text field, menu, keyboard inset or system wording |
| `routes-and-links.md` | adding or renaming a tool or screen, or touching navigation, deep links, quick actions, link params or `resolveLegacyPath` |
| `tabs-and-headers.md` | touching the tab bar, stack headers, large titles, `Stack.Toolbar`, `Link.Menu`, Back gestures or keyboard insets |
| `screens.md` | building or changing a screen: `Readout`, scrub rows, stage screens and their gestures, sheets, the favorites row, display strings |
| `safelight.md` | adding a colour, a `Modal`, a photo picker or a status bar change, or touching Safelight itself |
| `storage-and-film-log.md` | reading or writing stored state, or changing film log schemas, roll status, gear or query caching |
| `location-and-sharing.md` | touching frame locations, `expo-location`, `expo-maps`, the roll map, or the CSV and GPX exports |
| `camera-and-photos.md` | touching the Meter's readings, the camera, the negative inverter's frames or files, picking, saving or sharing a photo, or updating vision-camera |
| `native-extensions.md` | touching the Live Activity, timer pill, widgets, Control Center controls, App Group, config plugins or `app.json` plugin order |
| `accessibility-audit.md` | adding a screen, or reading or fixing a result of the CI accessibility audit |
| `android-system.md` | touching timer alerts, notifications, widgets, tiles, app shortcuts or permissions on Android (`modules/dorkroom-system`) |
| `spotlight.md` | touching the Spotlight index, App Intents or `dorkroom://search` |

These hold everywhere, because breaking one loses user data or goes unnoticed:

- Never add the Info.plist key `AppGroupIdentifier`, and never change an MMKV
  instance id: either one loses saved data (`native-extensions.md`,
  `storage-and-film-log.md`).
- Film log schema changes are additive and optional, and never add a value to an
  existing enum (`storage-and-film-log.md`).
- Coordinates never go in route params, logs, widgets or Spotlight
  (`location-and-sharing.md`).
- Use the semantic colour classes and theme hooks, never raw `bg-white/..` or hex
  alpha, and wrap a `Modal`'s content in `ModalRoot` or `SafelightRoot` (`safelight.md`,
  `android.md`).
- Nothing comes before a screen's scroll view, or the large title stops
  collapsing (`tabs-and-headers.md`).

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

## Styling

- NativeWind v4 with **Tailwind v3** syntax (not the web app's v4). The
  `postinstall` script `scripts/link-nativewind-tailwind.mjs` symlinks v3 into
  NativeWind; it also runs as `eas-build-post-install` so remote builds get the
  same link.
- NativeWind ignores `Pressable` style callbacks (`style={({ pressed }) => ...}`
  becomes `{}`): use a plain style object and `active:` classes. A test enforces
  it.
- **NativeWind's rem is 14, not 16**, so `min-h-11` is 38.5 points. Every control
  takes `min-h-touch` / `min-w-touch` (44 on iOS, 48 on Android) or
  `TOUCH_TARGET` in a style object. `hitSlop` does not count on Android: its
  accessibility check measures the view.
- Text grows to about 3.1x on iOS and 2x on Android. Rows wrap or stack
  (`ResponsiveRow`, `StepperRow`, `isLargeTextScale`), `numberOfLines` comes from
  `useLineLimit`, and a `maxFontSizeMultiplier` has a comment saying why.
- `accessibility-source.test.ts` fails on a `Pressable` with no role, an input
  with no label, a `Modal` with no escape or focus trap, and hand-written greys.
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
- `package.json` is the only place the version is written. `app.config.ts`
  injects it into the Expo config on top of the static `app.json`; never add
  `version` to `app.json`. EAS owns the build number (`appVersionSource:
  remote`). See `README.md`, "Versioning".
- Never apply the `eas-build` label to a PR unless you intend to trigger a build.
