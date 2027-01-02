# Logic: persistence and calculator links

Persisted state is keyed from `constants/storage-keys.ts` and goes through the
`KeyValueStorage` seam (`services/key-value-storage.ts`: synchronous
`getItem` / `setItem` / `removeItem` of strings). Adapters: localStorage (web,
the default), in-memory (`createMemoryStorage`, tests), and MMKV (iOS, in
`apps/mobile/src/lib/mmkv-storage.ts`, since this package must not depend on
`react-native-mmkv`).

Calculators persist through `usePersistedCalculator(definition, binding)`
(`hooks/use-persisted-calculator.ts`). It owns hydrate (once on mount, each
field checked by its validator, an invalid field keeps its default), the
300ms debounced write, clear, and reset. The definition comes from
`definePersistedCalculator(storageKey, fieldSchemas, defaults)` next to the
calculator's schema; the binding is `{ form, values }` for a TanStack Form or
`{ values, setValues, onReset? }` for `useState`. Storage keys and persist-key
order are pinned by `__tests__/schemas/calculator-persistence.test.ts` and the
web hydration tests, because changing either drops users' saved state.

A calculator opens pre-filled from a URL through its link:
`defineCalculatorLink(definition, PARAMS)` next to the persistence definition,
with the param map in `constants/calculator-link-params.ts` (no runtime
imports, so web routes can read it cheaply). `link.read(search)` returns
validated field values, which go to `usePersistedCalculator` as `overrides`
(applied once on mount, after the stored snapshot); `link.build(values)` goes
the other way. A map is flat (one param, one field): a field another field
must mirror is the calculator's business, as border does in its web
controller. Param names are pinned by
`__tests__/utils/calculator-url-params.test.ts`; see the "Link Parameters"
section of `docs/pages.md`.

The hook reads its storage from `PersistenceStorageProvider`. The iOS app
provides MMKV once in `app/_layout.tsx`; with no provider it falls back to
`localStorage`, and a development build warns once if the host has none.
The border reducer (`use-border-calculator-state.ts`) validates its snapshot
whole rather than per field, so it does not use the hook, but it reads the
same provider.

Other persisted state (custom recipes, border presets) still
uses `globalThis.localStorage` through `createStorageManager`. On iOS that
global is an MMKV shim installed at app startup over the same MMKV instance,
so keep reads synchronous and never assume a browser `Storage` object.
