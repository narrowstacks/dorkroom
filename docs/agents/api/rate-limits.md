# API: authentication and rate limiting

Two access modes are supported from one Vercel project:

- `api.dorkroom.art/*`
  - Requires `X-API-Key`
  - Verifies key through Unkey
  - Returns `401` on missing/invalid keys
  - Returns `429` with `Retry-After` when key is rate-limited
  - Optional `X-Client-Id` header (opaque per-install id, `^[A-Za-z0-9_-]{8,64}$`)
    adds **per-client** rate limiting on top of the key's own limit: 60
    req/min for `client:<id>` plus a 240 req/min `ip:<ip>` ceiling (bounds
    id-rotation abuse from one address). This is how the iOS app, which ships
    one shared free-tier key, keeps installs from sharing a single 60 req/min
    budget. See `apps/mobile/src/lib/client-id.ts` and
    `apps/mobile/src/lib/api-config.ts`. Requests **without** the header get
    key-only limiting; a malformed value is treated as
    absent (never rejected). Implemented in
    `applyClientIdentityRateLimit`/`applyNamespaceRateLimit` in
    `utils/withHandler.ts`; the numbers live in `utils/rateLimitPolicy.ts`.

- `dorkroom.art/api/*`
  - No API key required
  - Anonymous rate limiting by client IP (30 req/min)
  - `/api/og` uses the same namespace and budget under a separate `og:<ip>`
    identifier, plus global `og-upstream` (per minute) and `og-upstream-day`
    budgets for its catalogue lookups,
    and fails open if Unkey is unreachable

When Unkey is not configured (`UNKEY_ROOT_KEY` missing), anonymous rate limiting is skipped with warning logs for local development.

Unkey outages (`utils/withHandler.ts`): the SDK client has a 3000 ms timeout
(`UNKEY_CLIENT_TIMEOUT_MS`), and every rate limit check runs with a 1500 ms
timeout and no retries (`RATE_LIMIT_REQUEST_OPTIONS`). The per-IP, per-client
and global budget checks fail open when Unkey is unreachable or times out
(logged, no key material), since a limiter outage must not take the site's
data down. Key verification fails closed with a `500` instead, in a single
attempt with no retries (`VERIFY_KEY_REQUEST_OPTIONS`), so an unverified key is
never let through and the caller gets a fast answer. A per-IP check that was
skipped (failed open, or Unkey not configured) also skips the global upstream
budget below, which would only wait out the same timeout.

## Global anonymous upstream budget

The per-IP limit bounds one caller, not the total, so anonymous
`dorkroom.art/api/*` requests to the Supabase proxies **with a query string**
also draw on two global buckets in the anonymous namespace (#598):
`api-upstream`, a burst cap of 60 req/min (`ANONYMOUS_UPSTREAM_RATE_LIMIT`),
then `api-upstream-day`, a cap of 2000 req/day
(`ANONYMOUS_UPSTREAM_DAILY_LIMIT`). Each charged request costs 1. The sizing
arithmetic against the Supabase Free plan quota sits beside the constants in
`utils/rateLimitPolicy.ts`; check real origin call counts in Vercel
observability before changing them.

`og.tsx`'s catalogue lookups are off this path: it calls the Supabase Edge
Functions directly (`utils/internalDataSource.ts`, #443), under its own OG
budget. Only its fallback, used when the Supabase env vars are missing (local
dev, a preview without them), requests filtered `/api/films`,
`/api/developers` or `/api/combinations` URLs and is charged here.

- Canonical paths first (`HandlerConfig.canonicalPath`, `/api/<name>`): on
  the website host, a raw `req.url` path that is not byte for byte the
  canonical one (case, percent-encoding, trailing slash, `.ts`) gets a `308`
  to it, query passed through untouched, with
  `public, max-age=0, s-maxage=86400`. It runs before the per-IP limiter: no
  Unkey or Supabase call, a cheap invocation, and the CDN caches it per
  variant. The query is never rewritten or redirected on: Vercel normalises
  query encoding before `req.url` and the cache key, so rewriting it looped
  (`?query=tri%20x` to `+` to itself). The app's own bare requests are
  already canonical; keyed `api.dorkroom.art` traffic is never redirected
- Then every request the CDN cannot absorb is charged: any query string
  (raw `req.url`, so `?junk=<x>`, which the proxy drops, still counts), or an
  `Authorization` or `Range` header (Vercel's CDN never caches those). A bare
  canonical URL without them is one CDN cache key per resource, so the CDN
  bounds it, and it is what the app itself fetches: exhausting the budget can
  never take the site's own data down
- Opt-in per handler (`HandlerConfig.upstreamBudget`): `createSupabaseProxy`
  sets it; `filmdev.ts` (no Supabase call) does not
- Checked after the per-IP limit, so a request that limit rejects is never
  charged and one noisy IP cannot spend the shared budget
- Keyed `api.dorkroom.art` traffic is never charged, so anonymous abuse cannot
  starve API-key holders
- Over budget: `503` with `Retry-After` and `Cache-Control: no-store`, and no
  `X-RateLimit-*`: the per-IP check passed (and sends none on success) and
  the global buckets are never exposed. Filtered requests stay refused until the
  bucket frees up, which for the daily one can take hours
- A passing anonymous response carries no `X-RateLimit-*` (it is CDN-cached
  and shared, so the headers would show later visitors the first caller's
  budget); anonymous 429s and keyed responses (no-store) keep them
- Fails open on any Unkey failure, like the OG limiter, and is not checked at
  all when the per-IP check before it was skipped
- Proxy responses carry `stale-if-error=86400`, so the CDN keeps serving the
  last good copy for a day if the origin fails (Vercel documents it for 500s,
  network and DNS errors; whether a 502 or 503 qualifies is unconfirmed)
