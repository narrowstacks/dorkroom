import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Mirror the tsconfig `@/* -> src/*` alias so tests can exercise modules
    // that import via `@/` (Metro/tsc resolve this; vitest needs it spelled out).
    // Array form on purpose: object-form aliases match by PREFIX, so a
    // 'react-native' key would also rewrite 'react-native-mmkv' and
    // 'react-native-nitro-modules' and break their resolution.
    alias: [
      {
        find: '@',
        replacement: fileURLToPath(new URL('./src', import.meta.url)),
      },
      // React Native's entry ships Flow-typed JS that Vite cannot parse, so any
      // module reaching it is unloadable. Point just that entry at a test
      // implementation so the real app modules can be imported and exercised.
      {
        find: /^react-native$/,
        replacement: fileURLToPath(
          new URL('./src/test/react-native.ts', import.meta.url)
        ),
      },
      // Both are native modules with no JS-only mode: expo-file-system only
      // forwards to the Expo runtime and Skia is a native canvas. See each file
      // for what it implements faithfully and what it refuses to fake.
      {
        find: /^expo-file-system\/legacy$/,
        replacement: fileURLToPath(
          new URL('./src/test/expo-file-system.ts', import.meta.url)
        ),
      },
      {
        find: /^@shopify\/react-native-skia$/,
        replacement: fileURLToPath(
          new URL('./src/test/react-native-skia.ts', import.meta.url)
        ),
      },
      // Reached only through react-native-mmkv, and only at import time — see
      // the stub for why it is safe and why it throws if actually called.
      {
        find: /^react-native-nitro-modules$/,
        replacement: fileURLToPath(
          new URL('./src/test/react-native-nitro-modules.ts', import.meta.url)
        ),
      },
      // Native-module entry points the timer's Live Activity code reaches. `expo`
      // reports every optional native module as missing (so the no-op path is
      // taken); expo-widgets and expo-maps must never be imported without their
      // native modules, so their stand-ins throw; expo-notifications is only
      // called at run time.
      {
        find: /^expo$/,
        replacement: fileURLToPath(
          new URL('./src/test/expo.ts', import.meta.url)
        ),
      },
      {
        find: /^expo-widgets$/,
        replacement: fileURLToPath(
          new URL('./src/test/expo-widgets.ts', import.meta.url)
        ),
      },
      {
        find: /^expo-maps$/,
        replacement: fileURLToPath(
          new URL('./src/test/expo-maps.ts', import.meta.url)
        ),
      },
      {
        find: /^expo-notifications$/,
        replacement: fileURLToPath(
          new URL('./src/test/expo-notifications.ts', import.meta.url)
        ),
      },
    ],
  },
  test: {
    environment: 'node',
    // The backup and storage tests do seconds of real work, and the full suite
    // runs them beside everything else: 5 s is not enough on a busy machine.
    testTimeout: 30_000,
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
