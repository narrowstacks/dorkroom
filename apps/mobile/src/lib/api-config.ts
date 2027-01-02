// Point the shared @dorkroom/api singleton at the public API for mobile.
//
// The `@dorkroom/logic` hooks (useFilms / useDevelopers / useCombinations) call
// fetch helpers bound to a module-level `apiClient` that defaults to the
// same-origin proxy ('/api') used by the web app. The native app has no proxy,
// so it must hit https://api.dorkroom.art directly with an X-API-Key. We
// reconfigure that singleton once, at startup, before any query runs.
import { configureApiClient, PUBLIC_API_BASE_URL } from '@dorkroom/api';
import { getClientId } from '@/lib/client-id';

/**
 * Free-tier public key (`dk_f_*`, 60 req/min, read-only public data). Inlined
 * at build time from `EXPO_PUBLIC_DORKROOM_API_KEY` (an EAS secret / .env
 * value). Never hard-code the key here — a missing value surfaces as an
 * auth error from the API, which the query error states handle.
 */
const API_KEY = process.env.EXPO_PUBLIC_DORKROOM_API_KEY;

/**
 * Where the catalogue is read from. Unset in every store and device build, which
 * use the public API. The screen-check builds in CI have no key, so they point
 * this at the website's own read-only proxy instead.
 */
const API_BASE_URL =
  process.env.EXPO_PUBLIC_DORKROOM_API_URL || PUBLIC_API_BASE_URL;

let configured = false;

/**
 * Configure the Dorkroom API client for native use. Idempotent; safe to call
 * from a module side-effect. Must run before the first films/developers/
 * combinations query.
 */
export function configureDorkroomApi(): void {
  if (configured) {
    return;
  }
  configureApiClient({
    baseUrl: API_BASE_URL,
    apiKey: API_KEY,
    // Per-install identity, sent as the X-Client-Id header by @dorkroom/api's
    // buildHeaders(), so the shared key's rate limit is applied per device
    // rather than globally across every install (see
    // utils/withHandler.ts's applyClientIdentityRateLimit).
    clientId: getClientId(),
  });
  configured = true;

  // Logged in release builds too: a build made without the key (a local EAS
  // build skips the gitignored .env) otherwise fails every API call with only
  // a generic "couldn't load" message on screen.
  if (!API_KEY && API_BASE_URL === PUBLIC_API_BASE_URL) {
    console.warn(
      '[dorkroom] EXPO_PUBLIC_DORKROOM_API_KEY is unset: live API requests ' +
        'will be rejected. Set it in apps/mobile/.env for Metro, or as an EAS ' +
        'environment variable for EAS builds (see .env.example).'
    );
  }
}
