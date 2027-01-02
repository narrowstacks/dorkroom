import type { ExpoConfig } from 'expo/config';
import pkg from './package.json';

/**
 * Turns a CalVer string from package.json into a valid iOS
 * `CFBundleShortVersionString`: one to three period-separated non-negative
 * integers. Zero-padded parts such as `2026.07.03` are normalized to
 * `2026.7.3` so the store never sees leading zeros. Anything else throws, so a
 * malformed version fails the build instead of the App Store upload.
 *
 * Lives in this file because Expo only transpiles the config file itself, not
 * local modules it imports.
 */
export function toBundleShortVersion(version: string): string {
  const parts = version.trim().split('.');
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) {
    throw new Error(
      `Invalid app version "${version}": expected 1 to 3 period-separated integers (e.g. 2026.10.30).`
    );
  }
  return parts.map((p) => String(Number(p))).join('.');
}

/** The environment variables the API key check reads. */
export type BuildEnv = Readonly<Record<string, string | undefined>>;

/** The value `.env.example` ships, for a `.env` copied but never filled in. */
const PLACEHOLDER_API_KEY = /^dk_f_x+$/;

/**
 * Stops an EAS build that would install an app with no recipes and no films.
 * Without the key the app still builds and opens, and then every request for
 * them is refused, so nobody notices until it is on a phone.
 *
 * Runs only on the machine that does the build (EAS sets `EAS_BUILD` there, for
 * `eas build --local` too), and not for the `development` profile, where Metro
 * supplies the key. A build pointed at another API needs no key.
 */
export function requireApiKeyForInstallableBuild(env: BuildEnv): void {
  if (env.EAS_BUILD !== 'true' || env.EAS_BUILD_PROFILE === 'development') {
    return;
  }
  if (env.EXPO_PUBLIC_DORKROOM_API_URL?.trim()) return;
  const key = env.EXPO_PUBLIC_DORKROOM_API_KEY?.trim();
  if (key && !PLACEHOLDER_API_KEY.test(key)) return;
  throw new Error(
    `EXPO_PUBLIC_DORKROOM_API_KEY is not set for the "${env.EAS_BUILD_PROFILE ?? 'unknown'}" build, ` +
      'so the app could not load recipes or films. EAS does not copy your .env file. ' +
      'Add the key as an EAS environment variable: see "The API key in EAS builds" in apps/mobile/README.md.'
  );
}

/**
 * app.json stays the static config. This file only overrides `version`, so
 * `package.json` is the single version source: Settings
 * (`Constants.expoConfig.version`), CFBundleShortVersionString and the
 * CHANGELOG all follow it. Do not add a `version` key to app.json.
 */
export default ({ config }: { config: ExpoConfig }): ExpoConfig => {
  requireApiKeyForInstallableBuild(process.env);
  return { ...config, version: toBundleShortVersion(pkg.version) };
};
