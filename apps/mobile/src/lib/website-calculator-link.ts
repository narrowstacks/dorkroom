// Links to the website's calculators (`https://dorkroom.art/lenses?focal=80`)
// that the system hands to the app: universal links and Android App Links.
import { borderCalculatorLink, decodePreset } from '@dorkroom/logic';
import {
  type HomeRoute,
  queryOf,
  TOOL_ID_BY_HOME_ROUTE,
  toolHref,
} from '@/lib/home/destination';
import { LINK_OPENED_PARAM } from '@/lib/link-prefill';
import { WEBSITE } from '@/lib/website-link';

/**
 * The website pages the app opens. The Android intent filter (app.json) and the
 * Apple template (docs/app-links) list the same ones, which the tests check.
 * `/development` and `/films` stay on the website: a recipe link can carry a
 * whole custom recipe, which the app cannot import yet, and the app has no film
 * database.
 */
export const WEBSITE_CALCULATOR_PATHS = [
  '/border',
  '/stops',
  '/resize',
  '/lenses',
  '/mat',
  '/reciprocity',
  '/exposure',
  '/negative-inverter',
] as const satisfies readonly HomeRoute[];

/** Params that mean nothing to a calculator screen: a shared border preset is
 * turned into plain params, `source` only marks a link as shared. */
const PRESET_PARAM = 'preset';
const SOURCE_PARAM = 'source';

/** The border values a shared preset holds, as the link params the screen reads;
 * none for an empty or unreadable preset. */
function presetParams(encoded: string): Record<string, string | undefined> {
  const preset = encoded === '' ? null : decodePreset(encoded);
  return preset === null ? {} : borderCalculatorLink.build(preset.settings);
}

/**
 * The app's path for a link to one of the website's calculators, with its
 * params kept and the opening marked (`at`), so the same link opened twice
 * applies twice. Undefined for any other link. The website's `/exposure` is
 * Camera Exposure and its `/stops` is the app's Exposure (#266), so these must
 * not go through the app's own legacy paths.
 */
export function resolveWebsiteCalculatorLink(
  link: string,
  opened: number
): string | undefined {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (url.hostname.toLowerCase() !== new URL(WEBSITE).hostname) {
    return undefined;
  }
  const pathname = url.pathname.replace(/\/+$/, '').toLowerCase();
  const path = WEBSITE_CALCULATOR_PATHS.find((known) => known === pathname);
  if (path === undefined) return undefined;

  const search: Record<string, string | undefined> = {};
  for (const [key, value] of url.searchParams) search[key] ??= value;
  const preset =
    path === '/border'
      ? // Old shares carried the preset in the hash.
        (search[PRESET_PARAM] ?? url.hash.slice(1))
      : '';
  delete search[PRESET_PARAM];
  delete search[SOURCE_PARAM];
  delete search[LINK_OPENED_PARAM];

  const params = { ...presetParams(preset), ...search };
  const query = queryOf(
    Object.keys(params).length > 0
      ? { ...params, [LINK_OPENED_PARAM]: String(opened) }
      : {}
  );
  return `${toolHref(TOOL_ID_BY_HOME_ROUTE[path])}${query}`;
}
