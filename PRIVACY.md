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
- Your scans, and what you note about a roll on the Dorkroom Scan page. The roll
  card (film, camera, ISO, date and notes) is kept in your browser. A film log
  you open there is read in the page and not kept, apart from what it fills in on
  the card. Locations from it go only into your own files, and only if you turn
  that on.
- IP addresses or device fingerprints stored against your activity.
- Any data sold, shared, or handed to advertisers. There are no ad networks
  here.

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
