# Mobile: tools, routes and links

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
  own scheme and the website's calculator pages; any other `https://` link and
  `exp+dorkroom://` pass through. Quick actions
  bypass this hook (the router calls `router.navigate` itself), so they are
  resolved in `src/lib/quick-action-route.ts`.
- `https://dorkroom.art/<calculator>` links go through
  `resolveWebsiteCalculatorLink`, never `resolveLegacyPath`: the website's
  `/exposure` is Camera Exposure, the app's old `/exposure` is the stops
  calculator. The pages are listed in `WEBSITE_CALCULATOR_PATHS`, `app.json`
  (`intentFilters`) and `apps/mobile/docs/app-links/`; a test keeps them equal.
  Never claim a page the app does not open: "Open on dorkroom.art" would come
  straight back to the app. `ios.associatedDomains` and the two website files are
  off until the owner supplies the ids (`apps/mobile/docs/app-links/README.md`).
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
- Android launcher shortcuts are set at runtime from `quick-action-items.ts`, the
  same four as `iosActions` in `app.json` (`android-system.test.ts` compares
  them). Widgets, tiles and the timer notification open `dorkroom://` links, so
  they go through `redirectSystemPath` like the iOS ones.
- Android hands an activity its old intent again when it is reopened from
  Recents, which would repeat a `start=last` link. `ReplayedLinkGuard`
  (`modules/dorkroom-system`) drops such an intent before React Native reads it.
