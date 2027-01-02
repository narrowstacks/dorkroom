# Privacy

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

## The iOS app

The Dorkroom iOS app shares its calculators and film data with the website, but it handles data differently. The sections above describe the website; this section describes the app.

- **No analytics.** The app has no analytics, crash reporting, advertising, or tracking code, and no cookies. It does not track you, so it never shows the App Tracking Transparency prompt. The Vercel Analytics events above are for the website only.
- **The light meter and camera.** The light meter reads the exposure time and ISO that the camera's own auto-exposure chooses for the scene and works out a reading from them. It does not analyze, record, or upload the camera's video frames. The negative inverter's live preview is processed on your device too. A photo is taken only when you press the shutter, and the app never uploads it. The app does not record sound.
- **Photos.** You choose a photo for a film log frame or the negative inverter with the system photo picker, which hands the app only the photo you picked. The app keeps its own copy, which can include details stored in the file, such as where the photo was taken. The app adds to your Photos library only when you tap Save in the negative inverter or turn on “Also save meter photos to Photos” in Settings (off by default), and it asks iOS for add-only permission. It never reads your library. If you use iCloud Photos, Apple syncs what is saved there as it does any other photo.
- **The film log stays on your device.** Rolls, frames, cameras, lenses, notes, and the photos attached to frames are stored only on your device, in the app's own storage. There is no account and no sync, and none of it is uploaded to us. It leaves the app only when you export or share it. Like other app data, iOS may include it in your device backups, depending on your backup settings. Deleting the app deletes it. The app keeps your settings, timer presets, favorite tools, recently opened tools and recipes, and last answers the same way, along with the last photo you opened in the negative inverter. What you type in the app's search is not sent to us.
- **Location.** The app looks up your location only when you tap “Add location” on a frame, and asks for permission the first time. It can do so only while you are using the app, never in the background. The coordinates, their accuracy, the altitude, and the time are saved with that frame in the film log. They are not sent to us, and the app does not look up a place name for them. “Remove” takes them off the frame. You can also type a place yourself.
- **The roll map.** A roll whose frames have locations has a map. Opening it shows an Apple map, so your device asks Apple for the map of the area in view, and Apple handles that request under its own privacy policy. The map does not show or ask for where you are now. Until you open it, nothing is requested.
- **Exports and sharing.** You can export a roll as a CSV or GPX file, back up the whole film log to a file, and share a calculator's result or a converted negative. An export or a backup includes your notes, places, and any frame locations you added. A backup also includes the photos attached to your frames, with any details stored in them such as where they were taken, unless you turn “Include photos” off. These files go only where you send or save them. The app keeps the last CSV, GPX, or backup file in its temporary storage until the next one or until the system clears it. When you restore a backup, the app reads it on your device, and keeps the film log from before, with its photos, on your device so you can undo the restore. That copy is removed once you undo, or after 30 days the next time you open the Restore screen, and the next restore replaces it.
- **Notifications.** The Process Timer asks to send notifications the first time you start a run, so it can alert you while the app is in the background. Your device schedules these alerts itself. There is no push service, and no notification token is created or sent. An alert shows the name of the timer stage.
- **Search on your device.** The app adds your rolls and recently opened recipes to the search on your iPhone or iPad (Spotlight). A roll's entry has its name, film, camera, lenses, exposure index, status, and number of frames. A recipe's entry has its film, developer, time, dilution, exposure index, and temperature. Notes, places, locations, and photos are never added. The entries stay in the index on your device, and deleting a roll removes its entry. If you ask a question through Siri, Apple handles what you say; the app then answers it on your device.
- **Widgets, Live Activities, and controls.** Widgets show the roll in your camera, your last answers, the timer, or your favorite tools, and a running timer shows its stages on the Lock Screen and in the Dynamic Island. Anyone who can see your screen can see them. To draw them, the app keeps just those details, and whether Safelight mode is on, in a storage area on your device that only the app and its widgets share. Notes, places, locations, and photos are never put there.
- **What the app sends over the network.** The only Dorkroom server the app contacts is api.dorkroom.art, to download the full film, developer, and recipe lists. Nothing from your film log, photos, searches, or calculators is part of those requests. The app keeps the downloads on your device so it works offline. As with any request, your IP address and the app and system version reach the server, and our web host, Vercel, can keep them in its ordinary request logs. The roll map is the only other thing the app loads, and it comes from Apple.
- **The per-install client ID.** Each request carries an ID that the app makes up the first time it runs, from the time of that first launch plus random characters. It is stored on your device, is not derived from your device, Apple Account, or advertising identifier, and is not linked to a name, email address, or any account. It exists so the API can limit how many requests each install makes per minute, instead of limiting all installs together. To do that, the API sends the ID and your IP address to Unkey, the rate-limiting service we use, which counts requests minute by minute. Dorkroom's API code does not write the ID to logs or to a database. Deleting the app deletes the ID from your device, and a new install makes a new one unless you restore the app from a backup.
- **Links.** Privacy Policy, Support, Open-source licenses, GitHub, and Newsletter in Settings, and source links in recipes, open in your browser, where the site you reach has its own policy.

## Opting out

Any content blocker or a browser's Do Not Track setting will stop analytics from
loading, and nothing in Dorkroom depends on it. Every calculator, recipe, and
film page works exactly the same with analytics blocked.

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
