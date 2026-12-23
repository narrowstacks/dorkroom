# /api - Vercel Serverless Functions

Serverless API endpoints deployed to Vercel that proxy requests to Supabase Edge Functions and filmdev.org.

Their shared helpers live in **`/utils` at the repo root**, not `api/utils`.
Handlers import them as `../utils/…`. Only `api/` is a Vercel entrypoint
directory, so anything importable but not itself a route belongs in `/utils`.

## Detail files

Read the matching file in `docs/agents/api/` (from the repo root) first:

| File | Read it when |
| --- | --- |
| `rate-limits.md` | touching auth, Unkey, `X-Client-Id`, any limit or budget, canonical redirects, or CDN caching of proxy responses |
| `link-previews.md` | touching `meta.ts`, `og.tsx`, `calculatorShare.ts` or `internalDataSource.ts`, or how the functions reach `@dorkroom/logic` |
| `environment.md` | adding or changing an env var, or bootstrapping an Unkey namespace |

In short: `api.dorkroom.art` needs an `X-API-Key`; `dorkroom.art/api/*` is
anonymous and limited per IP. When Unkey is
unreachable, key checks fail closed and limit checks fail open.

## Endpoints

Supabase proxies (built by `createSupabaseProxy`):

- `films.ts` - Film database queries
- `developers.ts` - Developer database queries
- `combinations.ts` - Development recipe combinations
- `stats.ts` - Aggregate database counts; takes no query params

Everything else:

- `filmdev.ts` - filmdev.org import endpoint; the one handler that calls `withHandler` directly
- `docs.ts` - `api.dorkroom.art` landing page
- `not-found.ts` - JSON 404 (`{ error, message, requestId }`) for any other path on
  `api.dorkroom.art`. Envelope only, never `withHandler`, which would demand
  an API key and turn a mistyped path into a 401. Answers every method with
  the 404 (`methods: 'any'`), since a 405 would claim the path exists
- `openapi.ts` - serves the OpenAPI 3.1 spec (`/openapi.json`)
- `reference.ts` - interactive API reference (Scalar) at `/reference`
- `meta.ts` - server-rendered meta tags for social crawlers (see `link-previews.md`)
- `og.tsx` - Open Graph card images via `@vercel/og` (edge runtime, own guards and
  upstream budgets; see `link-previews.md`)

Host-based routing lives in `vercel.json`: on `api.dorkroom.art` the bare paths
(`/films`, `/openapi.json`, `/reference`, …) map onto these handlers, while
`dorkroom.art` reaches the same functions under `/api/*`.

## OpenAPI Spec

The OpenAPI 3.1 document (`api/openapi-spec.json`) is **generated** from the Zod
schemas in `packages/api` by `scripts/generate-openapi.ts`. The builder lives at
`packages/api/src/dorkroom/openapi.ts` (exported from `@dorkroom/api` as
`buildOpenApiDocument`).

After changing any request/response schema or endpoint, regenerate it:

```bash
bun run openapi:generate
```

A vitest drift guard (`packages/api/src/dorkroom/__tests__/openapi.test.ts`)
fails if the committed JSON is stale. `openapi-spec.json` is excluded from
`bun fmt` (it is a generated artifact; see `ignorePatterns` in `bunfig.toml`). It is named distinctly from
`openapi.ts` because Vercel derives a function path from each file's basename:
`openapi.json` would collide with the `openapi.ts` handler.

## Core Pattern

Every Node handler runs inside the **request envelope**,
`withEnvelope(policy, handler)` from `../utils/requestEnvelope.ts`. Data
handlers add the **API-key layer** on top through `withHandler` from
`../utils/withHandler.ts`, either directly (`filmdev.ts`) or through
`createSupabaseProxy`. Nothing hand-rolls CORS, `OPTIONS`, or a method guard.

The envelope centralizes:

1. Request ID, user-agent normalization, request logging
2. Host classification (`ctx.isPublicApi`: `api.dorkroom.art`, or any host it
   cannot place)
3. `X-Content-Type-Options: nosniff` on every response
4. CORS per `policy.cors`: `'public-api'` (data endpoints), `'any-host'`
   (`openapi`, `not-found`), or `'none'`
5. `OPTIONS` answers **204** with `Allow`; a method outside `policy.methods`
   answers **405** with `Allow` and `{ error, allowed, requestId }`. `Allow`
   and `Access-Control-Allow-Methods` both list `policy.methods` plus `OPTIONS`
6. Cache policy: `policy.cache` pins `Cache-Control` (`publicApi` on the api
   host, `always` everywhere) before the handler runs. Handlers call
   `ctx.setCacheControl(value)` for a cacheable success, which is a no-op where
   a value is pinned, so no handler branches on host to pick its cache
7. Required env var validation
8. Outer error mapping (`AbortError`/`TimeoutError` => 504, fetch network => 502, generic => 500)

`withHandler` = envelope (`methods: ['GET']`, `cors: 'public-api'`,
`cache.publicApi: 'private, no-store'`) + `withApiKey`, which sets `Vary` and
runs host-based Unkey auth and rate limiting before the handler. Unkey is
reached only through the `UnkeyClient` interface; `HandlerConfig.createUnkeyClient`
swaps in a test stand-in, and deployed handlers get the real SDK client.

`docs.ts`, `openapi.ts`, `reference.ts`, `meta.ts`, and `not-found.ts` use the
envelope alone: they serve static or derived content and need no key. `meta.ts`
also allows `HEAD`, since some crawlers probe with it. `og.tsx` is edge
runtime and keeps its own guards (`link-previews.md`); its catalogue lookups can fan out
to several upstream calls per render, which is why it has its own rate
limit.

### Upstream fetches

Both data paths fetch through `fetchUpstreamJson(res, ctx, { url, headers,
label, cache })` in `../utils/fetchUpstreamJson.ts`: 30s timeout, non-OK to a
generic 502 (an `onUpstreamStatus` hook may claim a status first: the proxy
passes a 400 through, `filmdev` maps a 404), JSON `content-type` check,
declared `content-length` over 1 MB to 502, parse failure to 502, logging, and
the success cache through `ctx.setCacheControl`.

### Supabase proxies

A proxy route is a config object plus one call. `createSupabaseProxy` supplies
the upstream URL and headers, query sanitization against `allowedParams`, and
the 400 pass-through; `fetchUpstreamJson` does the rest:

```typescript
export const filmsProxyConfig: SupabaseProxyConfig = {
  name: 'films',
  allowedParams: ['query', 'fuzzy', 'limit', 'colorType', 'brand', 'slug'],
};

export default createSupabaseProxy(filmsProxyConfig);
```

`name` is both the Supabase Edge Function name and the log label. Exporting the
config separately lets tests drive the handler with an explicit
`HandlerContext`; `createSupabaseProxyHandler` returns the inner handler without
the `withHandler` wrapper for the same reason.

Adding a query param to a proxy means adding it to `allowedParams`. Anything not
on that list is dropped before the upstream call.

## Shared Utilities

All under `/utils`:

- `requestEnvelope.ts` - `withEnvelope`, the request envelope every Node handler uses
- `withHandler.ts` - the API-key layer (`withApiKey`) and `withHandler`
  (envelope + key layer) for data endpoints; Unkey integration
- `fetchUpstreamJson.ts` - the shared upstream JSON fetch described above
- `rateLimitPolicy.ts` - the one home for rate-limit policy: anonymous and
  per-client budgets, per-key tiers, and namespace
  resolution. Imported by `withHandler.ts`, `edgeRateLimit.ts`,
  `scripts/unkey-keys.ts`, and `api/docs.ts`. Edge-safe (no Node imports).
  `utils/__tests__/rateLimitPolicy.test.ts` fails if the limits quoted in
  `docs/API.md`, `docs/agents/api/`, or `docs/agents/api-client.md` drift from it
- `edgeRateLimit.ts` - edge-safe Unkey rate limit over plain `fetch` (no SDK,
  no Node imports), using the anonymous namespace and budget from `rateLimitPolicy.ts`
- `internalDataSource.ts` - edge-safe target for `og.tsx`'s catalogue
  lookups: the Edge Function with the proxy credentials (`redirect: 'error'`,
  so they never follow a redirect), or the public API when those env vars are
  missing or the endpoint is not a bare `https:` origin. Logs the fallback
  once per isolate, naming the variables, never their values
- `queryPatterns.ts` - slug/UUID/ISO/brand/preset patterns shared by `meta.ts` and `og.tsx`
- `createSupabaseProxy.ts` - the proxy factory described above
- `queryValidation.ts` - allowlist-based query sanitization
- `serverlessLogger.ts` - structured serverless logs
- `routeMetadata.ts` - per-route titles and descriptions used by `meta.ts` and `og.tsx`
- `calculatorShare.ts` - shared calculator link previews for `meta.ts` and `og.tsx`,
  through `@dorkroom/logic/calculators` (see `link-previews.md`)
- `htmlEscape.ts` - `escapeHtml` for the HTML that `meta.ts` emits

## Testing

`bun run test:serverless` runs the `serverless` vitest project, defined at the
repo root in `vitest.config.ts`. It covers `api/__tests__`, `scripts/__tests__`,
and `utils/__tests__/*.test.ts` (a glob, so new `utils` tests are picked up
automatically).

`bun run typecheck:api` is a second, separate gate: it compiles `api/**` plus
`../utils/**` with **TypeScript 6** through `api/tsconfig.json`, matching what
`@vercel/node` does at deploy time. Test files are excluded from it. Both tasks
run inside `bun run test`.

## Request Flow

```
Client -> Vercel Serverless -> (Unkey auth/rate limit) -> Upstream API -> Response
```
