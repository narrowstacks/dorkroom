# API: required environment variables

Supabase proxy handlers (`films`, `developers`, `combinations`, `stats`),
and `og.tsx`'s catalogue lookups (which fall back to the public API without
them, rather than failing):

- `SUPABASE_MASTER_API_KEY` - Supabase secret API key (`sb_secret_...`) used as the `Bearer` token when calling Edge Functions
- `SUPABASE_ENDPOINT` - Project URL, e.g. `https://<ref>.supabase.co`
- `SUPABASE_PROXY_SECRET` - shared secret sent as the `x-proxy-secret` header on every outbound call, so the Edge Functions can reject requests that don't come through this proxy. The same value must be set as `PROXY_SHARED_SECRET` in the Supabase function environment; the functions fail closed (503) if it's unset there.

Unkey integration:

- `UNKEY_ROOT_KEY` - root key used for verification and anonymous rate limits
- `UNKEY_API_ID` - required for public API host configuration
- `UNKEY_API_KEY_PERMISSION` - required permission expression checked for every API key verification
- `UNKEY_ANON_NAMESPACE` (optional) - explicit pre-created namespace for anonymous IP rate limiting
- `UNKEY_CLIENT_NAMESPACE` (optional) - explicit pre-created namespace for the per-client (`X-Client-Id`) rate limiting on the keyed path; falls back to `${UNKEY_API_ID}-client`, then `dorkroom-client`

Operational note:

- Use `bun run keys:anon-bootstrap` to create/check the anonymous ratelimit
  namespace, and `bun run keys:anon-bootstrap -- --scope client` for the
  per-client one. Both resolve the namespace exactly as the runtime does
  (`getRateLimitNamespace` in `utils/rateLimitPolicy.ts`). In production the
  runtime fails closed (500) if a namespace is missing and the key lacks
  `create_namespace`, so bootstrap both before deploying.
- This command uses `UNKEY_ROOT_KEY` (runtime key), not `UNKEY_ADMIN_ROOT_KEY`.
