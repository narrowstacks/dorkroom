# CLAUDE.md

## What This Is

Dorkroom is an analog photography calculator app. Turborepo monorepo with React 19, TypeScript, Tailwind CSS 4, and the TanStack ecosystem (Query v5, Router v1, Form v1, Table v8, Virtual v3, Store v0.11).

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

There is no fixed dev port. The `@vercel/microfrontends` Vite plugin sets
`server.port` from a hash of the package name, and a plugin's config wins over
`vite.config.ts`, so the value in that file would be ignored (it is no longer
there). Today the app lands on **4503**; `turbo run dev` also starts the
microfrontends **local proxy on 3024**, which is the one that routes `/docs/*`
to the separate docs repo. Read both off the startup output rather than
assuming. Set `MFE_APP_PORT` to pin the app's port (`docker-compose.yml` does
this so its `4200:4200` mapping stays true); the local proxy on 3024 follows the
pinned port. Turbo runs `dev` in strict env mode, so the variable only reaches
Vite because the `dev` task lists it (and `MFE_DEBUG`) under `passThroughEnv` in `turbo.json`.

To reach the dev server from another machine, use the IP Vite prints under
`Network:`, or a Tailscale MagicDNS FQDN — `server.allowedHosts` permits
`.ts.net`. Any other hostname 403s with "Blocked request", and the 3024 proxy
binds loopback only, so it is not reachable remotely at all.

## Health Score (React Doctor)

**Enforced.** `bun run doctor` runs `react-doctor --blocking warning`, which
exits non-zero on any warning, and it is part of `bun run test`. CI runs the
same command, so a regression fails the PR rather than drifting unnoticed.

`react-doctor` is a pinned devDependency, not `npx @latest`, so Renovate
proposes upgrades as reviewable PRs. Upstream renames rules between versions,
and a suppression naming the old rule silently stops applying; a pinned
version turns that into one failing PR instead of a mystery.

Use `bun run doctor` to check, `bunx react-doctor --verbose` to see per-file
detail. See the `react-doctor` skill (`.claude/skills/react-doctor/`) for the
ruleset, `doctor.config.json` policy, and which rules are suppressed and why.

## Documentation

**Packages** (read before modifying):

- `packages/logic/CLAUDE.md` - TanStack Query/Form/Table patterns, mutations, schemas
- `packages/ui/CLAUDE.md` - Component patterns, Tailwind, accessibility
- `packages/api/CLAUDE.md` - API types, Raw vs Transformed types, error handling
- `api/CLAUDE.md` - Vercel serverless functions, Supabase proxy endpoints
- `apps/mobile/CLAUDE.md` - iOS app conventions and traps; build-vs-reload decisions are in the `ios-build` skill (`.claude/skills/ios-build/`)

**Reference:**

- `docs/pages.md` - All pages, their purposes, and functionality requirements
- `docs/API.md` - Public REST API reference for `api.dorkroom.art`

## Critical Rules

1. **Check current docs** (Context7 when it is connected, otherwise the official
   docs) before working with TanStack, Tailwind, or other dependencies. Several
   are on recent majors (Tailwind 4, TanStack Router/Form v1) whose APIs differ
   from older examples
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

When adding or changing routes/pages or API endpoints, regenerate the OG images.
See the `og-image-routes` skill (`.claude/skills/og-image-routes/`) for the
four-step procedure.

## Analytics and Privacy

Vercel Web Analytics custom events are declared in **one** place:
`apps/dorkroom/src/app/lib/analytics/tracked-events.ts`. Two constraints are
load-bearing there: at most **two properties per event** (the Pro-plan
ceiling; Vercel drops the surplus silently) and **closed unions or numbers
only, never free text**, so nothing a user typed can reach the wire. URL query
strings and hashes are stripped in `redact.ts` before any event is sent.

Analytics lives in the app, never in `packages/logic` or `packages/ui`. The
iOS app shares those packages and has no Vercel Analytics, so instrument at the
app-level action hooks (`use-calculator-analytics.ts`,
`use-search-analytics.ts`, `use-preference-analytics.ts`) and page components
instead.

Adding or changing an event means updating `tracked-events.ts`, `PRIVACY.md`, and
`apps/dorkroom/src/app/pages/privacy-page.tsx` **in the same PR**. This is
enforced: `tools/__tests__/analytics-privacy-sync.test.ts` compares the event
names in all three and fails if they diverge. It runs as `bun run test:docs`,
inside `bun run test`, and in CI. It lives at the repo root rather than in the
app so that a `PRIVACY.md`-only edit still busts turbo's cache.

## Versioning

**CalVer** (`YYYY.MM.DD`). Web and iOS version independently, each with its own
changelog (root `CHANGELOG.md` / `apps/mobile/CHANGELOG.md`). README badges are
workflow-synced by `.github/workflows/sync-readme-badges.yml`. Never hand-edit
them. See the `releasing` skill (`.claude/skills/releasing/`) before pushing to
main.

## Toolchain

Lint with `oxlint`, format with `bun fmt`, typecheck with `bun check` (Bun's
built-in TypeScript 7 checker). Build runs on **stable TypeScript 7** via the
`typescript-7` npm alias, since `bun check` emits no `.d.ts`; `typescript` is deliberately
held on **6.x** because TS 7.0 ships no programmatic API and `@vercel/node`
resolves `typescript` from the project to build the functions in `api/`. Do not
collapse the two. **Renovate** manages all dependencies (`renovate.json`);
Dependabot was dropped because its bun support is blind to the `typescript-7`
alias, unifies versions across workspace manifests, and desyncs react/react-dom
(issue #208). Type-aware rules run separately via `bun run lint:types` and are
not yet in the CI gate. Dependency pinning is two-tier, backstopped by the
`bunfig.toml` `minimumReleaseAge` gate. See the `toolchain` skill
(`.claude/skills/toolchain/`) for the full policy and rationale.

## Vercel Builds

**Vercel builds only commits marked in their subject line**: `[deploy]` for
production, `[preview]` for branch previews (`scripts/should-deploy.sh`).
Production stays on the last `[deploy]` commit, and the next one ships everything
merged since, so a batch of PRs produces one deployment.

Put `[deploy]` on the merge commit of:

- A standalone PR that changes the web build: anything outside `apps/mobile/`,
  `supabase/`, `docker/`, `docs/`, `scripts/`, `resources/`, `.github/`,
  `.claude/`, and `*.md`. `api/`, `utils/`, `packages/`, and root config all
  count.
- The **last PR of a batch or stack**, when any PR in the batch changed the web
  build, even if the last PR is docs-only. Earlier merges in the batch stay
  unmarked.

Everything else stays unmarked: mid-batch merges, iOS-only work, docs, CI.

Merge with an explicit subject, because that subject is what Vercel reads:

```bash
gh pr merge 700 --squash --subject "feat(web): new page (#700) [deploy]"  # deploys
gh pr merge 699 --squash --subject "feat(web): first step (#699)"         # does not
```

The PR title is unreliable here: GitHub's squash default uses the commit subject
for a single-commit PR. On a rebase merge, the last commit's subject decides. A
marker in the commit body does nothing.

For a preview, put `[preview]` in the subject of the branch's latest commit:
`git commit --allow-empty -m "chore: request preview [preview]"`. It never ships
production, even if it becomes the squash subject. To ship a batch whose last
merge went out unmarked, open a PR whose only commit is an empty
`chore: ship web [deploy]` and rebase-merge it (`gh pr merge --rebase`).
`main` requires a PR and a green `build-and-test` check, so a direct push is
rejected; only the deploy key used by the screenshot and badge workflows can
bypass that.

## Vercel Runtime

**Never pin `@vercel/node` in `vercel.json`.** It is an *official* builder: the
build image installs the version bundled with its own CLI and then hard-fails if
a `functions[].runtime` pin disagrees.

```
> Installing Builder: @vercel/node@5.10.1
Error: Failed to load Builders after installing them: @vercel/node@5.9.0 (version-mismatch)
```

A pin can only match by coincidence, and Vercel rolls the image forward on its
own schedule. `functions[].runtime` is for **community** runtimes
(`vercel-php@0.5.2`) only. Zero-config `api/` detection already builds every
entrypoint, `api/og.tsx` included.

**Bun on Vercel comes from `packageManager`, not the build image.** With an
`installCommand` override, Vercel installs with the *oldest* version of that
package manager in its image (bun 1.3.14 in Nov 2026), whose lockfile handling
differs from the pinned 1.4: a lockfile change that 1.4 accepts fails
`--frozen-lockfile` there. `vercel.json` therefore runs
`bunx "$(node -p ...packageManager)" install --frozen-lockfile`, so the bun
that installs is the one CI and local dev use. Bump bun in `packageManager`
only.

The Node major is set by root `package.json` `engines.node` (currently `24.x`),
which **overrides** the Vercel dashboard setting. Change it here, not there.
Diagnose build failures from the full log (the `Installing Builder` line above
the error names the real cause), not the error string alone.

## Pull Requests

**Every PR that changes rendered output must include before/after screenshots.**
That means a route, a shared component, a theme token, or a calculator's
displayed result: anything a user would see. Use the **`pr-screenshots`** skill.
It maps the diff to the affected routes, captures each one before (from the
merge-base) and after, and uploads the images to GitHub's CDN. Nothing is
committed to the repo.

If a PR has no rendered output (an `api/` change, a config bump, tests), say so
in the description in one line. Silence is ambiguous: a reviewer can't tell
whether screenshots were considered or forgotten.

**Every PR must use the template at `.github/PULL_REQUEST_TEMPLATE.md`.**
Fill in every section: check the actual boxes that apply, list real changes,
and delete nothing. When creating a PR with `gh pr create`, start the body from
the template file rather than writing a freeform description. Issues likewise
use the forms in `.github/ISSUE_TEMPLATE/`.

**Every PR and issue must be labeled.** Pick from the existing labels
(`gh label list`): at least one type label (`bug`, `enhancement`, `adjustment`,
`refactoring`, `documentation`, `dependencies`) plus any area labels that apply
(`api`, `infobase`, per-calculator/page labels, etc.). Add `claude` to anything
Claude Code creates. Never apply `eas-build` unless an EAS build is intended:
that label triggers builds. Don't invent new labels without asking.

**The README homepage screenshot is opt-in.** The `Homepage Screenshot`
workflow re-captures `resources/dorkroom-homepage.webp` only when the merged
PR carries the **`home page`** label or a commit message (the PR title, for a
squash merge) contains **`[screenshot]`**. Use the label for PRs whose subject
is the home page itself; use `[screenshot]` when a PR elsewhere (a theme token,
a shared component) visibly changes what the home page shows above the fold at
desktop width. A shared component the home page merely renders is not a reason
on its own. Even when opted in, the script skips the commit if the new capture
is within capture noise of the old one.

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

Single-context: one `CONTEXT.md` and one `docs/adr/` at the repo root, neither
created yet. See `docs/agents/domain.md`.
