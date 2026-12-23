# @dorkroom/api

API client, Zod schemas, and TypeScript types for the Dorkroom API. Shared by
the web app, the iOS app, and the OpenAPI generator.

## Structure

```
src/
├── dorkroom/
│   ├── client.ts    # DorkroomApiClient, singleton, TanStack Query fetchers
│   ├── schemas.ts   # Zod schemas for every raw API payload
│   ├── types.ts     # Raw and transformed types, DorkroomApiError
│   ├── openapi.ts   # buildOpenApiDocument(), derives the spec from the schemas
│   └── index.ts     # Re-exports all four
└── index.ts         # Package entry
```

`openapi.ts` is the source of `api/openapi-spec.json`. Change a schema here and
run `bun run openapi:generate` from the repo root, or the drift guard fails.

## Using or changing the client

Read `docs/agents/api-client.md` (from the repo root) before calling a fetcher
with params, constructing or configuring a client, or handling its errors.
In short:

- The web app fetches the bare lists and filters client-side. Params are for
  keyed `api.dorkroom.art` callers; from the web app they spend a shared budget.
- Invalid rows are dropped and reported, so a short list is not always a bug.
- Every failure is a `DorkroomApiError`, except an abort, which is never wrapped.

## Type Conventions

### Raw vs Transformed

API returns snake_case, app uses camelCase:

- `RawFilm` (snake_case) becomes `Film` (camelCase)
- `RawDeveloper` becomes `Developer`
- `RawCombination` becomes `Combination`

The client transforms automatically.

The Raw types (and `FilmAlias`, `Stats`) are `z.infer` of the zod schemas in
`src/dorkroom/schemas.ts`, which the client validates every response against.
Add or change a wire field in the schema only, never in a hand-written
interface; the type follows, and drift becomes a compile error.

### Null Handling

Use explicit `null` for API nulls (not optional):

```typescript
// Correct
grainStructure: string | null;

// Incorrect
grainStructure?: string;
```

## Exports

All types and functions through the package index. Never import internal paths.
