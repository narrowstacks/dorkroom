---
name: dev-server
description: Dorkroom web dev server ports, the microfrontends proxy, and reaching it from another machine. Use when the dev server lands on an unexpected port, /docs doesn't load locally, a hostname gets "Blocked request", or you need to pin the port.
---

# Dev server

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
`Network:`, or a Tailscale MagicDNS FQDN: `server.allowedHosts` permits
`.ts.net`. Any other hostname 403s with "Blocked request", and the 3024 proxy
binds loopback only, so it is not reachable remotely at all.
