# Privacy policy

The version of this document rendered for readers lives at
[dorkroom.art/privacy](https://dorkroom.art/privacy). This copy is the one that
travels with the source.

## The short version

Dorkroom has no accounts and no cookies. It counts which tools get used so the
ones people rely on keep getting attention, and it does that without collecting
anything that could identify you or reveal what you were working on. Your
recipes, favorites, and calculator settings are stored in your own browser and
never leave it.

## What we use

- **[Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy)**
  for page views and the events listed below.
- **Vercel Speed Insights** for page load timings.

Both are cookieless, and neither builds a profile of you across sites or visits.

Every URL is stripped of its query string and hash before it is sent. That
matters here because Dorkroom encodes real work in URLs: a shared border preset
carries your print dimensions, and the home, film and recipe pages carry what
you searched for. None of that reaches the analytics service. The redaction runs in
[`redact.ts`](apps/dorkroom/src/app/lib/analytics/redact.ts) and is wired up in
[`main.tsx`](apps/dorkroom/src/main.tsx) and
[`__root.tsx`](apps/dorkroom/src/routes/__root.tsx).

## What the page address holds

What you search for on the home, film and recipe pages, and the numbers in a
link you share, are kept in the page's address. That is what brings them back when you press Back, reload, or send someone the
link. It also means they are in your browser's history, and in any link you
copy from the address bar.

Typing a search sends its text nowhere. If you reload the page, or open a link
or bookmark with a search in it, your browser asks our web host, Vercel, for
that address, as it does on any website. The search is then part of the
request, and the host can keep it in its ordinary request logs. We do not add
it to analytics.

## Every event we record

The catalog below is generated from, and must stay in sync with,
[`tracked-events.ts`](apps/dorkroom/src/app/lib/analytics/tracked-events.ts).

| Event | When it fires | What it records |
| --- | --- | --- |
| `share` | You create a share link for a calculation, a preset, a recipe or a film. Sharing the same link again on the same page is not counted again. | Which tool, and whether the link was copied, shared natively, or shown for copying by hand. |
| `share_opened` | You open a link someone else shared with you. Links from a Share button carry a `source=share` marker so the page can tell; links from the site search never do. | Which tool the link points at. |
| `recipe_saved` | You save a custom development recipe. | Whether it was new or an edit, and whether you typed it or imported it. |
| `recipe_deleted` | You delete a custom recipe. | Nothing else; there is no bulk-delete action. |
| `recipe_imported` | You import a recipe from filmdev.org. | Whether the import succeeded. |
| `favorite_toggled` | You favorite or unfavorite a recipe. | Whether it was added or removed. |
| `calculator_used` | A calculator produces a result, once per calculator per visit. | Which calculator, and which mode (for example print size vs enlarger height). |
| `preset_applied` | You tap a built-in preset. | Which calculator, and the preset value — an EV, a stop increment, a focal length in mm, an exposure time in seconds, or a built-in preset's position in the list (mat board sizes, border presets). Presets you save yourself are never tracked. |
| `theme_changed` | You switch themes. | Which theme you switched to. |
| `units_changed` | You switch between imperial and metric, or change volume units. | Which setting, and which unit. |
| `search_no_results` | A search returns nothing. | Which page, and how many filters were active. Never the search text. |
| `home_search` | A search on the home page settles (once per search, not per keystroke). One brought back by the page address, as after a reload, is not counted. | What kind of answer it showed (a recipe, a calculator, a list of matches, or nothing) and how many matches it listed. Never the search text. |
| `nav_search` | A search from the search button in the navigation bar settles (once per search, not per keystroke). | What kind of answer it showed (a recipe, a calculator, a list of matches, or nothing) and how many matches it listed. Never the search text. |
| `detail_opened` | You open a film or recipe detail view. | Whether it was a film or a recipe. |
| `film_recipe_opened` | You click a development recipe on a film's page. | Nothing else; which film or recipe is not sent. |
| `filter_applied` | You apply a filter. | Which page, and which filter control. Never the value you chose. |
| `app_error` | Something crashes. | Which of Dorkroom's pages you were on, chosen from a fixed list. Never the error message, and never a path you typed. |
| `route_not_found` | You land on a page that does not exist. | Whether you arrived from inside Dorkroom, from elsewhere, or directly. |

Each event carries at most two of these short labels and nothing else. There is
no identifier tying one event to another, so they cannot be reassembled into a
session or a person.

## What we never collect

- Accounts, names, email addresses, or any way to contact you.
- Cookies. Dorkroom sets none, for analytics or anything else.
- Anything you type, in analytics: search terms, recipe names, notes, or print
  dimensions. See [What the page address holds](#what-the-page-address-holds)
  for the one place a search can show up.
- Your saved recipes, favorites, and presets. These live in your browser and are
  never uploaded.
- IP addresses or device fingerprints stored against your activity.
- Any data sold, shared, or handed to advertisers. There are no ad networks
  here.

## The phone app

The Dorkroom app for iOS and Android shares its calculators and film data with the website, but it handles data differently. The sections above describe the website; this section describes the app. Where the two systems differ, it says so.

- **No analytics.** The app has no analytics, crash reporting, advertising, or tracking code, and no cookies. The Vercel Analytics events above are for the website only.
- **The light meter and camera.** The light meter reads the exposure settings that the camera itself reports for the scene, such as exposure time and ISO, and works out a reading from them. It does not analyze, record, or upload the camera's video frames. The negative inverter's live preview is processed on your device too. A photo is taken only when you press the shutter, and the app never uploads it. The app does not record sound.
- **Photos.** You choose a photo for a film log frame or the negative inverter with the system photo picker, which hands the app only the photo you picked. The app keeps its own copy, which can include details stored in the file, such as where the photo was taken. The app adds to your photo library or gallery only when you tap Save in the negative inverter or turn on “Also save meter photos” in Settings (off by default). On iOS it asks for add-only permission; on Android saving needs none. It never reads your library. If your library syncs, through iCloud Photos or Google Photos for example, what is saved there syncs as any other photo does.
- **The film log stays on your device.** Rolls, frames, cameras, lenses, notes, and the photos attached to frames are stored only on your device, in the app's own storage. There is no account and no sync, and none of it is uploaded to us. It leaves the app only when you export, back up, or share it, or as part of your device's own backup (see below). The app keeps your settings, timer presets, a running timer, favorite tools, recently opened tools and recipes, and last answers the same way, along with the last photo you opened in the negative inverter. What you type in the app's search is not sent to us.
- **Your device's own backups.** If you have device backups turned on, iOS can include the app's data, the film log and its photos among it, in your iCloud or computer backup, and Android can include it, without the photos, in the backup kept with your Google Account or copy it, usually with the photos, when you set up a new phone. Apple or Google handles those backups, you turn them on or off in your device's settings, and we cannot see them.
- **Location.** The app looks up your location only when you tap “Add location” on a frame, and asks for permission the first time. It can do so only while you are using the app, never in the background. Your device's own location service works out the position. The coordinates, their accuracy, the altitude, and the time are saved with that frame in the film log. They are not sent to us, and the app does not look up a place name for them. “Remove” takes them off the frame. You can also type a place yourself.
- **The roll map.** A roll whose frames have locations has a map. On iOS, opening it shows an Apple map, so your device asks Apple for the map of the area in view, and Apple handles that request under its own privacy policy. Until you open it, nothing is requested. On Android, the app draws the frames itself and requests nothing; if you tap “Open in Maps”, it hands that one frame's coordinates to the map app on your phone. The map does not show or ask for where you are now.
- **Exports, backup files, and sharing.** You can export a roll as a CSV or GPX file, back up the whole film log to a file, and share a calculator's result or a converted negative. An export or a backup includes your notes, places, and any frame locations you added. A backup also includes your timer presets and favorite tools, and the photos attached to your frames, with any details stored in them such as where they were taken, unless you turn “Include photos” off. These files are not encrypted, and they go only where you send or save them. The app keeps the last CSV, GPX, or backup file in its temporary storage until the next one or until the system clears it. When you restore a backup, the app reads it on your device, and keeps the film log from before, with its photos, on your device so you can undo the restore. That copy is removed once you undo, or after 30 days the next time you open the Restore screen, and the next restore replaces it.
- **Notifications.** The Process Timer asks to send notifications the first time you start a run, so it can alert you while the app is in the background. Your device schedules these alerts itself. There is no push service, and no notification token is created or sent. A notification shows the timer's stages and the time left.
- **Search on your iPhone.** On iOS, the app adds your rolls and recently opened recipes to the search on your device (Spotlight). A roll's entry has its name, film, camera, lenses, exposure index, status, and number of frames. A recipe's entry has its film, developer, time, dilution, exposure index, and temperature. Notes, places, locations, and photos are never added. The entries stay in the index on your device, and deleting a roll removes its entry. If you ask a question through Siri, Apple handles what you say; the app then answers it on your device. The Android app adds nothing to the phone's search.
- **Widgets, timer displays, and quick controls.** Widgets show the roll in your camera, your last answers, the timer, or your favorite tools, and a running timer shows its stages on the lock screen, in the Dynamic Island on iOS, or in a notification on Android. Anyone who can see your screen can see them. To draw them, the app keeps just those details, and whether Safelight mode is on, in storage on your device that only the app and its widgets can read. Notes, places, locations, and photos are never put there.
- **What the app sends over the network.** The only Dorkroom server the app contacts is api.dorkroom.art, over an encrypted connection, to download the full film, developer, and recipe lists. Nothing from your film log, photos, searches, or calculators is part of those requests. The app keeps the downloads on your device so it works offline. As with any request, your IP address and the app and system version reach the server, and our web host, Vercel, can keep them in its ordinary request logs. The map on iOS is the only other thing the app loads, and it comes from Apple.
- **The per-install client ID.** Each request carries an ID that the app makes up the first time it runs, from the time of that first launch plus random characters. It is stored on your device, is not derived from your device, Apple Account, Google Account, or advertising identifier, and is not linked to a name, email address, or any account. It exists so the API can limit how many requests each install makes per minute, instead of limiting all installs together. To do that, the API sends the ID and your IP address to Unkey, the rate-limiting service we use, which counts requests minute by minute. Dorkroom's API code does not write the ID to logs or to a database. Deleting the app deletes the ID from your device, and a new install makes a new one unless the app's data comes back from a device backup.
- **If a screen stops with an error.** The app sends nothing by itself. “Report on GitHub” opens your browser with the error text, the app version, and the system version filled in, with links, file paths, quoted text, and long numbers taken out. You can read and change it, and it becomes a public report only if you submit it.
- **Deleting your data.** You can delete any roll with its frames, camera, or lens in the app, and deleting the app deletes everything it stored. Files you exported, photos saved to your library, and device backups stay until you delete them yourself. We hold no copy of your film log and no account, so there is nothing of it on our side to delete. The request logs and rate-limit counts described above are kept by Vercel and Unkey for their own retention periods.
- **Links.** Privacy Policy, Support, GitHub, and Newsletter in Settings, and source links in recipes, open in your browser, where the site you reach has its own policy.

## Opting out

Any content blocker or a browser's Do Not Track setting will stop analytics from
loading, and nothing in Dorkroom depends on it. Every calculator, recipe, and
film page works exactly the same with analytics blocked.

## Who we are and how to reach us

Dorkroom, the website and the app, is made by Aaron F. Anderson. For a question about privacy, write to [aaron+dorkroom@affords.art](mailto:aaron+dorkroom@affords.art).

## Changing this document

Analytics events are declared in one place,
[`apps/dorkroom/src/app/lib/analytics/tracked-events.ts`](apps/dorkroom/src/app/lib/analytics/tracked-events.ts).
Adding or changing an event means updating three things together, in the same
pull request:

1. The event catalog in `tracked-events.ts`.
2. This file.
3. The table in
   [`apps/dorkroom/src/app/pages/privacy-page.tsx`](apps/dorkroom/src/app/pages/privacy-page.tsx),
   which is what visitors actually read.

A privacy policy that lists less than the app sends is worse than none at all.
