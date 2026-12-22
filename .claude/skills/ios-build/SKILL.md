---
name: ios-build
description: Decide whether an iOS app (apps/mobile) change needs only a Metro reload, a new development build, or a standalone preview build, and how to build and install it on a connected iPhone or the Simulator. Use before testing a mobile change on a device, after changing native config, plugins, dependencies or app.json, or when asked to "build", "install", "reload" or "run it on my phone".
user_invocable: true
---

# iOS build vs. reload

Three workflows, cheapest first. Pick the **cheapest one that covers your
change**. Full commands and credential setup are in `apps/mobile/README.md`.

When in doubt: if Metro Fast Refresh shows the change, you didn't need a build.
If it doesn't and the change was native, you needed **#2**.

## Which one for a given request?

| Your change / request | Workflow |
| --- | --- |
| "Tweak this screen / calculator / style / shared hook" | **1. Reload Metro** |
| "I changed metro/babel/tailwind config" or cache is stale | **1. Reload with `--clear`** |
| "Test on my phone off this Wi-Fi (other network / cellular)" | **1. `server --tailscale`** |
| "Add a native module / change app.json plugins / permissions / icon / shortcuts" | **2. Dev build** + reinstall |
| "Test on my phone without Metro / share a build / demo / check the release bundle" | **3. Preview build** |

## Quick path: `scripts/ios.sh`

`scripts/ios.sh` wraps all three workflows so you don't have to remember the
`source`/`PATH`/`eas` incantation. Run from `apps/mobile`:

```bash
./scripts/ios.sh server              # 1. Metro dev server (JS/TS-only changes; hot reload)
./scripts/ios.sh server --tailscale  # 1b. same, but reachable over Tailscale (off-LAN device)
./scripts/ios.sh dev-build   # 2. local dev-client build, install + launch (native changes)
./scripts/ios.sh build       # 3. standalone preview build, install + launch (no Metro)
./scripts/ios.sh install     # (re)install the last built .ipa + launch
./scripts/ios.sh help        # usage
```

Flags: `--clear` (server, stale bundler cache), `--tailscale` (server, serve
over Tailscale, see below), `--port=N` (server), `--no-launch`, `--no-install`
(build only). The script auto-detects the connected iPhone, sources the App
Store Connect key env, and resolves `eas`/`fastlane`/`pod`/`bun` onto `PATH`
itself. It handles the gotchas that bite the raw commands:

- `eas` isn't on `PATH` in a fresh shell (node/npm are nvm lazy-load shims,
  `eas` has none), so it locates the nvm node bin that actually has `eas`.
- Builds stream the **full** log to `/tmp/dorkroom-build.log` via `tee`, never
  `tail`, which buffers the real Xcode error and masks the exit code.
- One-time prereqs still apply (see "One-time prerequisites" at the end):
  `brew install fastlane`, the iOS platform component in Xcode, and first-build
  credential generation. The sections below document what each command does.

## 1. Just reload Metro, for JS/TS-only changes

Use when you changed **only** JavaScript/TypeScript: components, screens, hooks,
styling (`className`), types, or shared logic in `@dorkroom/logic` /
`@dorkroom/api`. The installed dev client picks it up over Fast Refresh, no
rebuild.

```bash
cd apps/mobile
bunx expo start --dev-client --host lan        # phone on same Wi-Fi; save, hot reload
```

Restart Metro with `--clear` (not a native rebuild) when the **bundler** config
changes or its cache goes stale: edits to `metro.config.js`, `babel.config.js`,
`global.css`/Tailwind config, adding or removing a **JS-only** dependency, or
weird stale-module errors.

```bash
bunx expo start --dev-client --host lan --clear
```

**Over Tailscale (off-LAN device):** `./scripts/ios.sh server --tailscale`. Use
when the phone isn't on the same Wi-Fi (other network, cellular). Plain-HTTP
Metro can't work here: iOS ATS treats Tailscale's `100.64.0.0/10` CGNAT range
as non-local (unlike your `192.168.x` LAN), and this dev build has no
`NSAllowsArbitraryLoads`. The flag serves Metro over **trusted HTTPS** instead.
It mints a Let's Encrypt cert for this Mac's MagicDNS name (`tailscale cert`,
which requires HTTPS enabled on the tailnet), binds Metro to loopback
advertising that hostname, and fronts it with `tailscale serve`. It prints a
`dorkroom://` deep link; the phone needs Tailscale connected with MagicDNS
("Use Tailscale DNS") on. Ctrl-C tears the proxy down. No native rebuild, still
Fast Refresh.

## 2. New development build, for native changes (dev client over Metro)

Rebuild the native dev client when the change touches **native code or native
config**, because Metro can't hot-reload native:

- adding, removing, or upgrading a dependency with **native iOS code** (e.g.
  `expo-quick-actions`, `react-native-vision-camera`, `expo-location`,
  `expo-maps`, anything with a config plugin)
- editing the **`plugins`** array in `app.json` or a plugin's options, including
  the local plugins in `plugins/` and the `expo-widgets` entry (a new
  `widgets[]` entry is a new widget in the extension)
- the local Expo module in `modules/` (`dorkroom-shared`), or the control Swift in
  `plugins/with-widget-controls/swift/`
- changing native iOS config: `Info.plist` keys, **permission/usage strings**,
  the **URL scheme**, bundle id, **deployment target**, app icon / splash
- **home-screen quick actions / SF Symbol shortcut items**, entitlements

```bash
source ~/.app-store-connect/eas-asc.env
cd apps/mobile
eas build --local --profile development --platform ios --non-interactive \
  --output /tmp/dorkroom-dev.ipa
```

Then install and launch on the connected device, with Metro running so it loads
JS at runtime:

```bash
DEV=$(xcrun devicectl list devices | awk '/connected/ && /iPhone/ {print $3; exit}')
xcrun devicectl device install app --device "$DEV" /tmp/dorkroom-dev.ipa
xcrun devicectl device process launch --device "$DEV" art.dorkroom.mobile
```

Sanity-check that a config-plugin change actually landed by reading the built
plist before installing, e.g.:

```bash
unzip -o -q /tmp/dorkroom-dev.ipa "Payload/Dorkroom.app/Info.plist" -d /tmp/dr-check
plutil -p /tmp/dr-check/Payload/Dorkroom.app/Info.plist | grep -A20 ShortcutItems
```

A JS bundle running on a dev client older than a native module does not crash:
the app's loaders fall back to a no-op with one development warning (Live
Activity, widgets, Spotlight, App Group defaults, location, maps). If a native
feature silently does nothing, suspect a stale dev client before the code.

> **First build after adding the widget extension is interactive.** eas-cli
> cannot create the new App ID `art.dorkroom.mobile.widgets`, the App Group
> `group.art.dorkroom.mobile` or the extension's provisioning profile in a
> `--non-interactive` local build. Run one interactive
> `eas build --platform ios --profile development --local` in your own terminal
> (App Store Connect API key auth, no Apple ID login), accept creating those and
> regenerating the app's own profile, then non-interactive builds work again.

## 3. Standalone (non-Metro) build, self-contained, no Mac or Metro

Use the **preview** profile when the build must run on the phone **without** a
dev machine or Metro. The JS is bundled in (release mode):

- testing on-device away from your machine, or handing a build to someone else
- demos, field testing, internal distribution
- verifying the **production-like release bundle** (minified JS, no dev menu)
  behaves the same as dev

```bash
source ~/.app-store-connect/eas-asc.env
cd apps/mobile
eas build --local --profile preview --platform ios --non-interactive \
  --output /tmp/dorkroom-preview.ipa
# install/launch with the same devicectl commands as above
```

## Simulator build

No signing team is needed; the Simulator's ad-hoc signing carries the App
Group entitlement, so do not pass `CODE_SIGNING_ALLOWED=NO` (the widgets,
controls and Live Activity would lose the shared App Group).

```bash
cd apps/mobile
CI=1 bunx expo prebuild --platform ios   # cleans ios/ (see below)
xcodebuild -workspace ios/Dorkroom.xcworkspace -scheme Dorkroom \
  -configuration Debug -destination 'platform=iOS Simulator,id=<udid>' \
  -derivedDataPath ios/build build 2>&1 | tee /tmp/dorkroom-sim-build.log
xcrun simctl install <udid> ios/build/Build/Products/Debug-iphonesimulator/Dorkroom.app
```

Install over the existing app. Never uninstall it: that deletes the film log,
which has no server copy.

**Prebuild and `ios/`.** In this Expo CLI (`@expo/cli` for SDK 57) plain
`expo prebuild` cleans by default (`clean: !args['--no-clean']`): it deletes
`ios/` and recreates it ("Clearing ios" in the log), which is safe only because
`ios/` is generated and gitignored. `expo prebuild --no-clean` keeps `ios/` and
applies the mods to the existing project, Pods groups included. Use the default
(clean) after changing plugins, `app.json` or native dependencies, or when the
project looks wrong; `--no-clean` to keep local edits in `ios/` or to save the
template copy. Either way `pod install` runs afterwards.

Simulator helpers:

- `idb ui button LOCK` locks and wakes the Simulator, `HOME` leaves the app (the
  Lock Screen shows a Live Activity banner). The Simulator does not draw the
  Dynamic Island regions and does not suspend apps the way an iPhone does, so
  check those on a device.
- Control Center: swipe down from the top-right, tap `+`, "Add a Control";
  Dorkroom's controls are in the gallery.
- To fake a Control Center Safelight write from the host:
  `xcrun simctl spawn <udid> defaults write <group container>/Library/Preferences/group.art.dorkroom.mobile.plist safelightChangedAt -int <ms>`
  (`-int`: `-float` is single precision and rounds a millisecond stamp by
  minutes, which can make it older than the app's).

## One-time prerequisites

For #2/#3: Expo login, the App Store Connect API key (Apple 2FA is
YubiKey-only), and device registration; see `apps/mobile/README.md`. Local
builds also need **Fastlane** (`brew install fastlane`) and the **iOS platform
component** installed in Xcode (`xcodebuild -downloadPlatform iOS`, or
Settings, then Components). The platform is required even when
`xcodebuild -showsdks` already lists the iOS SDK.
