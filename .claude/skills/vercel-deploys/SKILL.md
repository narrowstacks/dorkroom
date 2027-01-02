---
name: vercel-deploys
description: When Dorkroom commits get [deploy] or [preview], how to merge so Vercel sees the marker, and the Vercel runtime rules (@vercel/node, bun, Node version). Use when merging a PR, requesting a preview, shipping an unmarked batch, editing vercel.json, or debugging a Vercel build.
---

# Vercel deploys

## Marking builds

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
`chore: ship web [deploy]` and squash-merge it with that subject. A rebase merge
drops an empty commit, so nothing builds (#790).
`main` requires a PR and a green `build-and-test` check, so a direct push is
rejected; only the deploy key used by the screenshot and badge workflows can
bypass that.

## Runtime and build image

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
