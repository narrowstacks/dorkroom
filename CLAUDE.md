# CLAUDE.md

## What This Is

Dorkroom is an analog photography calculator app. Turborepo monorepo with React 19, TypeScript, Tailwind CSS 4, and the TanStack ecosystem (Query v5, Router v1, Form v1, Virtual v3, Store v0.11).

**Structure:**

- `apps/dorkroom/` - Main React application (Vite SPA)
- `apps/mobile/` - iOS app (Expo, React Native) reusing @dorkroom/logic and @dorkroom/api
- `packages/ui/` - Shared UI components (@dorkroom/ui)
- `packages/logic/` - Business logic, hooks, schemas (@dorkroom/logic)
- `packages/api/` - API client and types (@dorkroom/api)
- `api/` - Vercel serverless functions (proxy to Supabase)
- `utils/` - Shared helpers for the `api/` functions. Repo root, not `api/utils/`

`dorkroom.art/docs` is served by a **separate repo** through Vercel
Microfrontends. `apps/dorkroom/microfrontends.json` declares which paths route
there (`/docs/*`, `/keystatic*`, `/api/search`, `/llms-full.txt`). Nothing under
those paths lives in this repo.

## Essential Commands

```bash
# Development
bun run dev                               # Start dev server (port comes from the
                                          # microfrontends plugin — read Vite's banner)
bun run build                             # Build all packages

# Verification (run before considering done)
bun run test                              # lint, lint:root, test, build, typecheck,
                                          # typecheck:api, typecheck:tools, test:serverless,
                                          # test:docs, doctor (typecheck:tools runs
                                          # tsconfig.tools.json over tools/ and scripts/ tests)
bun run lint                              # oxlint + `bun fmt --check` over the whole repo
bun run test:unit "pattern"               # Run only tests matching pattern
bun run doctor                            # React Doctor alone; fails on any warning

# Formatting (run after verification passes)
bun run format
```

CI runs exactly `bun run test`, so a green local run means a green pipeline.

A Stop hook runs `scripts/check.sh` (lint, plus tests and typecheck for the
workspaces changed against main, about 15s) before Claude ends a turn, and sends
it back if anything fails. The hook, `scripts/check.sh` and
`.claude/settings.json` are deny-listed for Claude edits; change them yourself.

### Dev Server Ports

There is no fixed dev port. Read it from Vite's banner (usually 4503). The
proxy that serves `/docs/*` is on 3024. For pinning the port or remote access,
use the `dev-server` skill.

## Health Score (React Doctor)

`bun run doctor` fails on any warning and is part of `bun run test`, so CI
enforces it. Rules and suppressions: the `react-doctor` skill.

## Documentation

**Packages** (read before modifying):

- `docs/agents/` - Detail files the ones below point to, by task
- `packages/logic/CLAUDE.md` - TanStack Query/Form patterns, mutations, schemas
- `packages/ui/CLAUDE.md` - Component patterns, Tailwind, accessibility
- `packages/api/CLAUDE.md` - API types, Raw vs Transformed types, error handling
- `api/CLAUDE.md` - Vercel serverless functions, Supabase proxy endpoints
- `apps/mobile/CLAUDE.md` - iOS app conventions and traps; build-vs-reload decisions are in the `ios-build` skill (`.claude/skills/ios-build/`)

**Reference:**

- `docs/pages.md` - All pages, their purposes, and functionality requirements
- `docs/API.md` - Public REST API reference for `api.dorkroom.art`

## Critical Rules

1. **Check the current official docs** before working with TanStack, Tailwind,
   or other dependencies. Several are on recent majors (Tailwind 4, TanStack
   Router/Form v1) whose APIs differ from older examples
2. **Never use `any`**. Use specific types or `unknown`
3. **Import only published entry points.** `@dorkroom/api` exposes a single
   root entry. `@dorkroom/logic` also publishes `/calculators` (pure calculator
   modules, no React, for `api/` and `utils/`). `@dorkroom/ui` also publishes
   subpaths (`/forms`, `/calculator`, `/border-calculator`,
   `/development-recipes`, `/films`). All are declared in each package's
   `exports` map. Anything not in an `exports` map is an internal path and off
   limits.
4. **Avoid circular dependencies** between packages
5. **Avoid using "warning" or "error" in file names**, which raises false warning and error flags in the build log.

## OG Image Generation

When adding or changing routes, pages or API endpoints, regenerate the OG images
with the `og-image-routes` skill.

## Analytics and Privacy

Analytics lives in the app, never in `packages/logic` or `packages/ui`, and never
sends anything a user typed. Changing an event means updating three files in the
same PR: use the `analytics-events` skill.

## Versioning

**CalVer** (`YYYY.MM.DD`). Web and iOS version independently, each with its own
changelog. README badges are synced by a workflow, so leave them alone. Use the
`releasing` skill before pushing to main.

## Toolchain

Lint with `oxlint`, format with `bun fmt`, typecheck with `bun check`. Two
TypeScripts are installed on purpose: `typescript-7` compiles, and `typescript`
stays on 6.x because `@vercel/node` needs its API. Do not collapse the two.
Renovate manages dependencies. Use the `toolchain` skill before changing any of
this or adding a dependency.

## Vercel Builds

**Vercel builds only commits marked in their subject line**: `[deploy]` for
production, `[preview]` for branch previews. Put `[deploy]` on a standalone PR
that changes the web build, or on the last PR of a batch that did; leave
everything else unmarked. Merge with an explicit subject, because that is what
Vercel reads:

```bash
gh pr merge 700 --squash --subject "feat(web): new page (#700) [deploy]"
```

Use the `vercel-deploys` skill for what counts as a web change, previews, and
before editing `vercel.json` or debugging a Vercel build. Never pin
`@vercel/node` there.

## Pull Requests

Every PR needs all three; the `pr` skill has the details:

- Before/after screenshots if rendered output changes (`pr-screenshots` skill),
  or one line saying there is none.
- The template at `.github/PULL_REQUEST_TEMPLATE.md`, every section filled in.
- Existing labels: at least one type label, area labels that apply, and `claude`
  on anything Claude Code creates. `eas-build` triggers a build, so add it only
  when one is intended.

## Git

- Conventional commits, short messages
- Confirm before committing; never push without explicit request
- `main` rejects merge commits. Land branches by squash or rebase

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `narrowstacks/dorkroom`, via the `gh` CLI; new
issues and PRs must use the templates in `.github/` and carry type + area
labels. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map to identically named labels, all of which
exist on GitHub. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: ADRs are in `docs/adr/`; `CONTEXT.md` belongs at the repo root but
isn't created yet. See `docs/agents/domain.md`.
