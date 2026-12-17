---
name: verify
description: Prove a change works in the running app, not just in tests. Use before calling any change to web rendered output or calculator behaviour done, when asked to "verify", "check it works", or "click through it", and before opening a PR that touches apps/dorkroom, packages/ui, or packages/logic.
user_invocable: true
---

# Verify

Tests can all pass while the feature is broken. This skill drives the real app
the way a user would and looks at the result. The Stop hook's
`scripts/check.sh` covers lint, unit tests and typecheck, so don't repeat those
here.

Works from a fresh clone, headless, with no secrets: the dev server proxies
public API data, and nothing here needs `agentrun`.

## 1. Decide what to exercise

From `git diff main...HEAD --stat`, list the routes the change reaches
(`docs/pages.md` maps pages to routes). For each one, write down:

- **The happy path**: the input a user would type and the output they should see.
  For a calculator, pick inputs whose answer you can work out by hand or from
  `packages/logic` directly, and state the expected number.
- **One thing that should fail or be rejected**: an empty field, a zero, a
  negative, an out-of-range value. It should show a validation message, not
  `NaN`, `Infinity` or a blank card.

## 2. Start the app

```bash
bun run dev   # in the background; read the port from Vite's banner (usually 4503)
```

There is no fixed port. Don't assume 4200.

## 3. Drive it and capture

Write a shot list to the scratchpad and run the PR screenshot script against the
running server. Its `actions` (`fill`, `click`, `select`, `waitFor`,
`scrollTo`) are enough to enter inputs and reach a result:

```json
{
  "shots": [
    { "id": "happy", "route": "/exposure", "viewport": "desktop", "theme": "light",
      "actions": [{ "fill": "#aperture", "value": "8" }, { "waitFor": "[data-testid=result]" }] },
    { "id": "reject", "route": "/exposure", "viewport": "mobile", "theme": "dark",
      "actions": [{ "fill": "#aperture", "value": "0" }] }
  ]
}
```

```bash
bun run scripts/pr-screenshots.ts <shot-list.json> --base-url http://localhost:<port> --out-dir .pr-screenshots/verify
```

Selectors above are illustrative: read the page component for real ones.
Mobile layout needs the `mobile` viewport here, since the Chrome extension can't
resize on this machine.

## 4. Look, then report

Open every image with the Read tool and compare it with what you wrote down in
step 1. Report per route: expected, observed, pass or fail, and the image path.
A shot you didn't look at doesn't count as verified.

If something is wrong, fix it and rerun from step 3. Stop the dev server when
you're done.
