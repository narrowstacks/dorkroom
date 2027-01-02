export const WEBSITE = 'https://dorkroom.art';

/** First path segments that only mean something inside the app. */
const APP_ONLY = new Set([
  'shoot',
  'develop',
  'print',
  'more',
  'film-log',
  'favorites',
  'log-frame',
  'timer',
]);

/**
 * The website's address for a path the app has no screen for, such as
 * `/films`. An in-app path leads to the site's front page: the website has no
 * page for it either, and its ids belong to this phone.
 */
export function websiteUrl(path: string): string {
  const clean = `/${path.replace(/^\/+/, '')}`;
  const first = clean.slice(1).split(/[/?#]/, 1)[0].toLowerCase();
  return first === '' || APP_ONLY.has(first) ? WEBSITE : `${WEBSITE}${clean}`;
}
