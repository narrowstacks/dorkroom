---
name: analytics-events
description: Dorkroom analytics event rules, including where events are declared, the property and privacy limits, and the three files that must change together. Use when adding, changing or removing a tracked event, or editing PRIVACY.md or the privacy page.
---

# Analytics and privacy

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
