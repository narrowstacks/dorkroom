# API: link previews (`meta.ts`, `og.tsx`, `calculatorShare.ts`)

- `meta.ts` - server-rendered meta tags for social crawlers. `vercel.json`
  rewrites any non-`/api/` path to it when the user-agent matches a known
  crawler, so link previews get per-route titles out of an SPA. Unknown or
  duplicated query params get a 308 to the canonical URL rather than a 400,
  because shared links routinely carry `utm_*` junk. A calculator route also
  accepts its link params, the home page accepts its search (`q`, up to 200
  characters, never read or echoed; today `/` is served from the filesystem
  before the crawler route, so only a direct call sees it), and every route
  accepts the share marker `source` (any value, never part of the card). A calculator link gets its own title,
  description and card (`utils/calculatorShare.ts`).
- `og.tsx` - Open Graph card images via `@vercel/og` (edge runtime). Reads
  `route`, `film`, `developer`, and `recipe` params, plus a calculator
  route's link params, for which it draws the result (border, lens, resize,
  mat) or a text card (stops, reciprocity, exposure). See the `og-image-routes`
  skill. `og.tsx` runs on the edge, outside the Node-only envelope, so it
  carries its own guards: unknown params 400; malformed values (checked by
  `utils/queryPatterns.ts`, the same patterns `meta.ts` uses) are treated as
  absent before any upstream lookup; fonts are cached per isolate; and every
  request other than a bare static card (`?route=<known page>`) is limited per
  IP through `utils/edgeRateLimit.ts`. Over the limit it answers a `no-store`
  307 to the static card rather than a 429, so crawlers still get an image.
  Its film, developer and combination lookups go through
  `utils/internalDataSource.ts`: straight to the Supabase Edge Functions with
  the proxy's own credentials when `SUPABASE_ENDPOINT`,
  `SUPABASE_MASTER_API_KEY` and `SUPABASE_PROXY_SECRET` are all set, else
  through the public `/api/*` (local dev). Going through the public API would
  key the anonymous limit on the function's egress IP and share one 30/min
  budget among every render (#443). The choice rests on env vars only, never
  on a request header, so a caller cannot opt in. In its place, every render
  that looks anything up is charged its worst-case call count (`upstreamLookupCost`:
  1 per film or developer, plus `MAX_COMBINATION_PAGES` for a recipe) against
  two global buckets after the per-IP check, as Unkey `cost`: `og-upstream`,
  a 1200/min burst cap (`OG_UPSTREAM_RATE_LIMIT`), then `og-upstream-day`,
  10000 a day (`OG_UPSTREAM_DAILY_LIMIT`), both in `utils/rateLimitPolicy.ts`.
  The daily number assumes the Supabase **Free** plan (about 500k Edge
  Function invocations a month, and a project over quota can be restricted);
  revisit it if the plan changes. It bounds OG cards only; the public
  `/api/*` path has its own global budget (`rate-limits.md`). Over either bucket, the same
  `no-store` 307 to the static card, never a slug-only card the CDN would
  keep for a day, with `Retry-After` but no `X-RateLimit-*` (those report
  only the caller's own per-IP budget). Like the per-IP check, both fail open
  if Unkey is down, so the page cap is what still bounds one render then.
- `calculatorShare.ts` - shared calculator link previews for `meta.ts` and
  `og.tsx`: accepted link params, title, description and drawing. It imports
  the published **`@dorkroom/logic/calculators`** entry (pure modules, no
  React), never the package root, so the param names, validation (each
  calculator's `*Link.read`) and math are the calculator's own rather than
  copies. That entry resolves to logic's built `dist/`:
  - Vercel: the functions are traced after the build command. The app
    reaches logic through a path alias, not a package dependency, so turbo's
    `^build` does not build logic for it: `vercel.json`'s `buildCommand`
    filters `@dorkroom/logic` in explicitly. Drop that filter and the
    functions fail to build (`Cannot find module
    '@dorkroom/logic/calculators'`). `@vercel/node` follows the `exports`
    map to `dist/calculators.js` for both the Node and the edge function,
    and compiles the ESM output to CommonJS for Node
  - `typecheck:api` (TypeScript 6, `node10` resolution, which ignores
    `exports`): `typesVersions` maps it to `dist/calculators.d.ts`; turbo
    runs `@dorkroom/logic#build` first
  - `test:serverless`: vitest follows `exports`; turbo builds logic first

  Both turbo tasks depend on `@dorkroom/logic#build`, so a logic change busts
  their caches. The edge bundle for `og.tsx` grows by zod (about 100 KB
  gzipped)
