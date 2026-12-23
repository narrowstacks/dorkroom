---
name: pr
description: Dorkroom pull request conventions — scope and size, the repo PR template, labels, and screenshots. Use when opening, splitting, or describing a pull request.
user_invocable: true
---

# Pull Requests in Dorkroom

Three hard requirements: before/after screenshots, the template, and labels.

## Scope and size

One PR does one thing and can merge on its own. Aim for under 200 changed lines,
and treat 500+ as a signal to split.
When a feature is bigger than that, split it along seams that each build and
pass `bun run test` on their own (e.g. logic in `packages/logic`, then the UI
that consumes it) and stack them, each based on the previous branch.

Keep unrelated fixes out, even small ones spotted along the way. Mention them in
"Additional Notes" or open an issue instead.

## Screenshots

**Every PR that changes rendered output must include before/after screenshots.**
That means a route, a shared component, a theme token, or a calculator's
displayed result: anything a user would see. Use the **`pr-screenshots`** skill.
It maps the diff to the affected routes, captures each one before (from the
merge-base) and after, and uploads the images to GitHub's CDN. Nothing is
committed to the repo.

If a PR has no rendered output (an `api/` change, a config bump, tests), say so
in the description in one line. Silence is ambiguous: a reviewer can't tell
whether screenshots were considered or forgotten.

**The README homepage screenshot is opt-in.** The `Homepage Screenshot`
workflow re-captures `resources/dorkroom-homepage.webp` only when the merged
PR carries the **`home page`** label or a commit message (the PR title, for a
squash merge) contains **`[screenshot]`**. Use the label for PRs whose subject
is the home page itself; use `[screenshot]` when a PR elsewhere (a theme token,
a shared component) visibly changes what the home page shows above the fold at
desktop width. A shared component the home page merely renders is not a reason
on its own. Even when opted in, the script skips the commit if the new capture
is within capture noise of the old one.

## Description

**Every PR must use the template at `.github/PULL_REQUEST_TEMPLATE.md`.**
Fill in every section: check the actual boxes that apply, list real changes,
and delete nothing. When creating a PR with `gh pr create`, start the body from
the template file rather than writing a freeform description. Issues likewise
use the forms in `.github/ISSUE_TEMPLATE/`.

Don't retype the template, because it changes. By section:

- **Changes Made**: what changed and why, specific enough that a reviewer knows
  where to start in a multi-file diff.
- **Type of Change / Testing / Checklist**: tick only what is actually true.
- **Screenshots**: the `pr-screenshots` skill, or the one-line "no rendered
  output" statement.
- **Breaking changes**: call out anything that affects `@dorkroom/api` npm
  consumers, the public REST API, or persisted user data (localStorage keys,
  the iOS film log).

## Labels

**Every PR and issue must be labeled.** Pick from the existing labels
(`gh label list`): at least one type label (`bug`, `enhancement`, `adjustment`,
`refactoring`, `documentation`, `dependencies`) plus any area labels that apply
(`api`, `infobase`, per-calculator/page labels, etc.). Add `claude` to anything
Claude Code creates. Never apply `eas-build` unless an EAS build is intended:
that label triggers builds. Don't invent new labels without asking.

## Before opening

Run `bun run test` and `bun run format`, and review your own diff for leftover
debug code and unrelated changes.
