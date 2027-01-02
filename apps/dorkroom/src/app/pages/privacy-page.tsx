import { GitBranch } from 'lucide-react';

interface TrackedEvent {
  name: string;
  fires: string;
  records: string;
}

/**
 * Kept deliberately in sync with the event catalog in
 * `app/lib/analytics/tracked-events.ts`. If an event is added there, it belongs here
 * too: a privacy page that lists less than the app sends is worse than none.
 */
const TRACKED_EVENTS: TrackedEvent[] = [
  {
    name: 'share',
    fires:
      'You create a share link for a calculation, a preset, a recipe or a film. Sharing the same link again on the same page is not counted again.',
    records:
      'Which tool, and whether the link was copied, shared natively, or shown for copying by hand.',
  },
  {
    name: 'share_opened',
    fires:
      'You open a link someone else shared with you. Links from a Share button carry a source=share marker so the page can tell; links from the site search never do.',
    records: 'Which tool the link points at.',
  },
  {
    name: 'recipe_saved',
    fires: 'You save a custom development recipe.',
    records:
      'Whether it was new or an edit, and whether you typed it or imported it.',
  },
  {
    name: 'recipe_deleted',
    fires: 'You delete a custom recipe.',
    records: 'Nothing else; there is no bulk-delete action.',
  },
  {
    name: 'recipe_imported',
    fires: 'You import a recipe from filmdev.org.',
    records: 'Whether the import succeeded.',
  },
  {
    name: 'favorite_toggled',
    fires: 'You favorite or unfavorite a recipe.',
    records: 'Whether it was added or removed.',
  },
  {
    name: 'calculator_used',
    fires: 'A calculator produces a result, once per calculator per visit.',
    records:
      'Which calculator, and which mode (for example print size vs enlarger height).',
  },
  {
    name: 'preset_applied',
    fires: 'You tap a built-in preset.',
    records:
      "Which calculator, and the preset value — an EV, a stop increment, a focal length in mm, an exposure time in seconds, or a built-in preset's position in the list (mat board sizes, border presets). Presets you save yourself are never tracked.",
  },
  {
    name: 'theme_changed',
    fires: 'You switch themes.',
    records: 'Which theme you switched to.',
  },
  {
    name: 'units_changed',
    fires: 'You switch between imperial and metric, or change volume units.',
    records: 'Which setting, and which unit.',
  },
  {
    name: 'search_no_results',
    fires: 'A search returns nothing.',
    records:
      'Which page, and how many filters were active. Never the search text.',
  },
  {
    name: 'home_search',
    fires:
      'A search on the home page settles (once per search, not per keystroke). One brought back by the page address, as after a reload, is not counted.',
    records:
      'What kind of answer it showed (a recipe, a calculator, a list of matches, or nothing) and how many matches it listed. Never the search text.',
  },
  {
    name: 'nav_search',
    fires:
      'A search from the search button in the navigation bar settles (once per search, not per keystroke).',
    records:
      'What kind of answer it showed (a recipe, a calculator, a list of matches, or nothing) and how many matches it listed. Never the search text.',
  },
  {
    name: 'detail_opened',
    fires: 'You open a film or recipe detail view.',
    records: 'Whether it was a film or a recipe.',
  },
  {
    name: 'film_recipe_opened',
    fires: "You click a development recipe on a film's page.",
    records: 'Nothing else; which film or recipe is not sent.',
  },
  {
    name: 'filter_applied',
    fires: 'You apply a filter.',
    records: 'Which page, and which filter control. Never the value you chose.',
  },
  {
    name: 'app_error',
    fires: 'Something crashes.',
    records:
      "Which of Dorkroom's pages you were on, chosen from a fixed list. Never the error message, and never a path you typed.",
  },
  {
    name: 'route_not_found',
    fires: 'You land on a page that does not exist.',
    records:
      'Whether you arrived from inside Dorkroom, from elsewhere, or directly.',
  },
];

const NEVER_COLLECTED = [
  'Accounts, names, email addresses, or any way to contact you.',
  'Cookies. Dorkroom sets none, for analytics or anything else.',
  'Anything you type, in analytics: search terms, recipe names, notes, or print dimensions. See “What the page address holds” for the one place a search can show up.',
  'Your saved recipes, favorites, and presets. These live in your browser and are never uploaded.',
  'IP addresses or device fingerprints stored against your activity.',
  'Any data sold, shared, or handed to advertisers. There are no ad networks here.',
];

/** The same text as "The phone app" in PRIVACY.md; `analytics-privacy-sync.test.ts` compares them. */
const APP_PRACTICES = [
  {
    title: 'No analytics.',
    body: 'The app has no analytics, crash reporting, advertising, or tracking code, and no cookies. The Vercel Analytics events above are for the website only.',
  },
  {
    title: 'The light meter and camera.',
    body: "The light meter reads the exposure settings that the camera itself reports for the scene, such as exposure time and ISO, and works out a reading from them. It does not analyze, record, or upload the camera's video frames. The negative inverter's live preview is processed on your device too. A photo is taken only when you press the shutter, and the app never uploads it. The app does not record sound.",
  },
  {
    title: 'Photos.',
    body: 'You choose a photo for a film log frame or the negative inverter with the system photo picker, which hands the app only the photo you picked. The app keeps its own copy, which can include details stored in the file, such as where the photo was taken. The app adds to your photo library or gallery only when you tap Save in the negative inverter or turn on “Also save meter photos” in Settings (off by default). On iOS it asks for add-only permission; on Android saving needs none. It never reads your library. If your library syncs, through iCloud Photos or Google Photos for example, what is saved there syncs as any other photo does.',
  },
  {
    title: 'The film log stays on your device.',
    body: "Rolls, frames, cameras, lenses, notes, and the photos attached to frames are stored only on your device, in the app's own storage. There is no account and no sync, and none of it is uploaded to us. It leaves the app only when you export, back up, or share it, or as part of your device's own backup (see below). The app keeps your settings, timer presets, a running timer, favorite tools, recently opened tools and recipes, and last answers the same way, along with the last photo you opened in the negative inverter. What you type in the app's search is not sent to us.",
  },
  {
    title: "Your device's own backups.",
    body: "If you have device backups turned on, iOS can include the app's data, the film log and its photos among it, in your iCloud or computer backup, and Android can include it, without the photos, in the backup kept with your Google Account or copy it, usually with the photos, when you set up a new phone. Apple or Google handles those backups, you turn them on or off in your device's settings, and we cannot see them.",
  },
  {
    title: 'Location.',
    body: "The app looks up your location only when you tap “Add location” on a frame, and asks for permission the first time. It can do so only while you are using the app, never in the background. Your device's own location service works out the position. The coordinates, their accuracy, the altitude, and the time are saved with that frame in the film log. They are not sent to us, and the app does not look up a place name for them. “Remove” takes them off the frame. You can also type a place yourself.",
  },
  {
    title: 'The roll map.',
    body: "A roll whose frames have locations has a map. On iOS, opening it shows an Apple map, so your device asks Apple for the map of the area in view, and Apple handles that request under its own privacy policy. Until you open it, nothing is requested. On Android, the app draws the frames itself and requests nothing; if you tap “Open in Maps”, it hands that one frame's coordinates to the map app on your phone. The map does not show or ask for where you are now.",
  },
  {
    title: 'Exports, backup files, and sharing.',
    body: "You can export a roll as a CSV or GPX file, back up the whole film log to a file, and share a calculator's result or a converted negative. An export or a backup includes your notes, places, and any frame locations you added. A backup also includes your timer presets and favorite tools, and the photos attached to your frames, with any details stored in them such as where they were taken, unless you turn “Include photos” off. These files are not encrypted, and they go only where you send or save them. The app keeps the last CSV, GPX, or backup file in its temporary storage until the next one or until the system clears it. When you restore a backup, the app reads it on your device, and keeps the film log from before, with its photos, on your device so you can undo the restore. That copy is removed once you undo, or after 30 days the next time you open the Restore screen, and the next restore replaces it.",
  },
  {
    title: 'Notifications.',
    body: "The Process Timer asks to send notifications the first time you start a run, so it can alert you while the app is in the background. Your device schedules these alerts itself. There is no push service, and no notification token is created or sent. A notification shows the timer's stages and the time left.",
  },
  {
    title: 'Search on your iPhone.',
    body: "On iOS, the app adds your rolls and recently opened recipes to the search on your device (Spotlight). A roll's entry has its name, film, camera, lenses, exposure index, status, and number of frames. A recipe's entry has its film, developer, time, dilution, exposure index, and temperature. Notes, places, locations, and photos are never added. The entries stay in the index on your device, and deleting a roll removes its entry. If you ask a question through Siri, Apple handles what you say; the app then answers it on your device. The Android app adds nothing to the phone's search.",
  },
  {
    title: 'Widgets, timer displays, and quick controls.',
    body: 'Widgets show the roll in your camera, your last answers, the timer, or your favorite tools, and a running timer shows its stages on the lock screen, in the Dynamic Island on iOS, or in a notification on Android. Anyone who can see your screen can see them. To draw them, the app keeps just those details, and whether Safelight mode is on, in storage on your device that only the app and its widgets can read. Notes, places, locations, and photos are never put there.',
  },
  {
    title: 'What the app sends over the network.',
    body: 'The only Dorkroom server the app contacts is api.dorkroom.art, over an encrypted connection, to download the full film, developer, and recipe lists. Nothing from your film log, photos, searches, or calculators is part of those requests. The app keeps the downloads on your device so it works offline. As with any request, your IP address and the app and system version reach the server, and our web host, Vercel, can keep them in its ordinary request logs. The map on iOS is the only other thing the app loads, and it comes from Apple.',
  },
  {
    title: 'The per-install client ID.',
    body: "Each request carries an ID that the app makes up the first time it runs, from the time of that first launch plus random characters. It is stored on your device, is not derived from your device, Apple Account, Google Account, or advertising identifier, and is not linked to a name, email address, or any account. It exists so the API can limit how many requests each install makes per minute, instead of limiting all installs together. To do that, the API sends the ID and your IP address to Unkey, the rate-limiting service we use, which counts requests minute by minute. Dorkroom's API code does not write the ID to logs or to a database. Deleting the app deletes the ID from your device, and a new install makes a new one unless the app's data comes back from a device backup.",
  },
  {
    title: 'If a screen stops with an error.',
    body: 'The app sends nothing by itself. “Report on GitHub” opens your browser with the error text, the app version, and the system version filled in, with links, file paths, quoted text, and long numbers taken out. You can read and change it, and it becomes a public report only if you submit it.',
  },
  {
    title: 'Deleting your data.',
    body: 'You can delete any roll with its frames, camera, or lens in the app, and deleting the app deletes everything it stored. Files you exported, photos saved to your library, and device backups stay until you delete them yourself. We hold no copy of your film log and no account, so there is nothing of it on our side to delete. The request logs and rate-limit counts described above are kept by Vercel and Unkey for their own retention periods.',
  },
  {
    title: 'Links.',
    body: 'Privacy Policy, Support, GitHub, and Newsletter in Settings, and source links in recipes, open in your browser, where the site you reach has its own policy.',
  },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-10">
      <h2
        className="mb-4 text-xl font-semibold"
        style={{ color: 'var(--color-text-primary)' }}
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

export function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div
        className="rounded-2xl border p-5 sm:p-6 lg:p-8"
        style={{
          backgroundColor: 'var(--settings-container-bg)',
          borderColor: 'var(--settings-container-border)',
        }}
      >
        <div className="mb-8 lg:mb-10">
          <h1
            className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl"
            style={{ color: 'var(--color-text-primary)' }}
          >
            Privacy policy
          </h1>
          <p
            className="mt-2 text-sm sm:mt-3 sm:text-base"
            style={{ color: 'var(--color-text-tertiary)' }}
          >
            What Dorkroom measures, why, and everything it deliberately does
            not.
          </p>
        </div>

        <Section title="The short version">
          <p
            className="text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Dorkroom has no accounts and no cookies. It counts which tools get
            used so the ones people rely on keep getting attention, and it does
            that without collecting anything that could identify you or reveal
            what you were working on. Your recipes, favorites, and calculator
            settings are stored in your own browser and never leave it.
          </p>
        </Section>

        <Section title="What we use">
          <p
            className="mb-3 text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            <a
              href="https://vercel.com/docs/analytics/privacy-policy"
              target="_blank"
              rel="noreferrer"
              className="underline footer-link"
            >
              Vercel Web Analytics
            </a>{' '}
            for page views and the events listed below, and Vercel Speed
            Insights for page load timings. Both are cookieless and neither
            builds a profile of you across sites or visits.
          </p>
          <p
            className="text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Every URL is stripped of its query string and hash before it is
            sent. That matters here because Dorkroom encodes real work in URLs:
            a shared border preset carries your print dimensions, and the home,
            film and recipe pages carry what you searched for. None of that
            reaches the analytics service.
          </p>
        </Section>

        <Section title="What the page address holds">
          <p
            className="mb-3 text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            What you search for on the home, film and recipe pages, and the
            numbers in a link you share, are kept in the page&rsquo;s address.
            That is what brings them back when you press Back, reload, or send
            someone the link. It also means they are in your browser&rsquo;s
            history, and in any link you copy from the address bar.
          </p>
          <p
            className="text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Typing a search sends its text nowhere. If you reload the page, or
            open a link or bookmark with a search in it, your browser asks our
            web host, Vercel, for that address, as it does on any website. The
            search is then part of the request, and the host can keep it in its
            ordinary request logs. We do not add it to analytics.
          </p>
        </Section>

        <Section title="Every event we record">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr
                  className="border-b"
                  style={{ borderColor: 'var(--color-border-secondary)' }}
                >
                  <th
                    className="py-2 pr-4 font-semibold"
                    style={{ color: 'var(--color-text-primary)' }}
                  >
                    Event
                  </th>
                  <th
                    className="py-2 pr-4 font-semibold"
                    style={{ color: 'var(--color-text-primary)' }}
                  >
                    When it fires
                  </th>
                  <th
                    className="py-2 font-semibold"
                    style={{ color: 'var(--color-text-primary)' }}
                  >
                    What it records
                  </th>
                </tr>
              </thead>
              <tbody>
                {TRACKED_EVENTS.map((event) => (
                  <tr
                    key={event.name}
                    className="border-b align-top"
                    style={{ borderColor: 'var(--color-border-muted)' }}
                  >
                    <td className="py-3 pr-4">
                      <code
                        className="rounded-lg px-1.5 py-0.5 text-xs"
                        style={{
                          backgroundColor: 'var(--color-border-muted)',
                          color: 'var(--color-text-primary)',
                        }}
                      >
                        {event.name}
                      </code>
                    </td>
                    <td
                      className="py-3 pr-4"
                      style={{ color: 'var(--color-text-secondary)' }}
                    >
                      {event.fires}
                    </td>
                    <td
                      className="py-3"
                      style={{ color: 'var(--color-text-secondary)' }}
                    >
                      {event.records}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p
            className="mt-4 text-sm"
            style={{ color: 'var(--color-text-tertiary)' }}
          >
            Each event carries at most two of these short labels and nothing
            else. There is no identifier tying one event to another, so they
            cannot be reassembled into a session or a person.
          </p>
        </Section>

        <Section title="What we never collect">
          <ul className="space-y-2">
            {NEVER_COLLECTED.map((item) => (
              <li
                key={item}
                className="flex gap-3 text-sm leading-relaxed sm:text-base"
                style={{ color: 'var(--color-text-secondary)' }}
              >
                <span aria-hidden="true">&mdash;</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="The phone app">
          <p
            className="mb-4 text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            The Dorkroom app for iOS and Android shares its calculators and film
            data with the website, but it handles data differently. The sections
            above describe the website; this section describes the app. Where
            the two systems differ, it says so.
          </p>
          <ul className="space-y-3">
            {APP_PRACTICES.map((item) => (
              <li
                key={item.title}
                className="text-sm leading-relaxed sm:text-base"
                style={{ color: 'var(--color-text-secondary)' }}
              >
                <strong style={{ color: 'var(--color-text-primary)' }}>
                  {item.title}
                </strong>{' '}
                {item.body}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Opting out">
          <p
            className="text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Any content blocker or a browser&rsquo;s Do Not Track setting will
            stop analytics from loading, and nothing in Dorkroom depends on it.
            Every calculator, recipe, and film page works exactly the same with
            analytics blocked.
          </p>
        </Section>

        <Section title="Who we are and how to reach us">
          <p
            className="text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Dorkroom, the website and the app, is made by Aaron F. Anderson. For
            a question about privacy, write to{' '}
            <a
              href="mailto:aaron+dorkroom@affords.art"
              className="underline footer-link"
            >
              aaron+dorkroom@affords.art
            </a>
            .
          </p>
        </Section>

        <Section title="Checking our work">
          <p
            className="mb-4 text-sm leading-relaxed sm:text-base"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Dorkroom is open source under the AGPLv3. The full event catalog
            lives in one file, and the URL redaction it passes through is a few
            lines next to it, so you do not have to take this page&rsquo;s word
            for any of it.
          </p>
          <a
            href="https://github.com/narrowstacks/dorkroom/blob/main/apps/dorkroom/src/app/lib/analytics/tracked-events.ts"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm transition-colors footer-link"
          >
            <GitBranch className="size-4" />
            <span>Read the event catalog on GitHub</span>
          </a>
        </Section>
      </div>
    </div>
  );
}

export default PrivacyPage;
