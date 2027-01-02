# Mobile: Spotlight and Ask Dorkroom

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
- Android has neither. It gives apps no private on-device search index to fill,
  and launchers show about four shortcuts, which the four tools use
  (`quick-action-items.ts`). `spotlight-effects.android.tsx` only sets those
  shortcuts, so the sync and its catalog queries stay out of the Android bundle.
