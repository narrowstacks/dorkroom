import { SITE_SEARCH_MAX_LENGTH } from '@dorkroom/logic/calculators';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  calculatorLinkParamNames,
  getCalculatorShareMetadata,
  readCalculatorShare,
} from '../utils/calculatorShare';
import { escapeHtml } from '../utils/htmlEscape';
import {
  BRAND_RE,
  ISO_RE,
  PRESET_RE,
  SLUG_RE,
  UUID_RE,
} from '../utils/queryPatterns';
import { type HandlerContext, withEnvelope } from '../utils/requestEnvelope';
import type { MetadataQuery, RouteMetadata } from '../utils/routeMetadata';
import {
  decodeBorderPreset,
  getRouteMetadata,
  isKnownRoutePath,
  normalizePath,
  SITE_NAME,
} from '../utils/routeMetadata';

/** Valid color filter values */
const COLOR_VALUES = new Set(['bw', 'color', 'slide']);
/** Valid status filter values */
const STATUS_VALUES = new Set(['active', 'discontinued', 'all']);

/**
 * Every query param this endpoint reads, `path` included. Anything else is
 * rejected before the origin `fetch` — see the guard at the top of `handler`.
 * Keep this in sync when adding a new param.
 *
 * `source` is the shared-link marker (`source=share`) every Share button adds.
 * It is accepted with any value and never changes the card, which spares a
 * shared film or recipe link the redirect an unknown param gets. A calculator
 * route also accepts its link params, and the home page its search (`q`), see
 * `cardParams`.
 */
const ALLOWED_PARAMS = new Set([
  'path',
  'film',
  'developer',
  'recipe',
  'color',
  'iso',
  'brand',
  'status',
  'preset',
  'source',
]);

/** Vercel collapses a repeated param into an array, which has no single value. */
function singleValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? undefined : value;
}

/**
 * Params `pathname` accepts, in canonical order: `ALLOWED_PARAMS`, then the
 * route's calculator link params (`calculatorLinkParamNames`, read from
 * @dorkroom/logic, so a link the calculator builds is never redirected away),
 * and on the home page its search, `q`. A search is accepted so its link gets
 * the home page's card without a redirect; it is never read, so nothing of it
 * reaches the card or the canonical URL.
 */
function cardParams(pathname: string): string[] {
  const params = new Set<string>(ALLOWED_PARAMS);
  const route = normalizePath(pathname);
  for (const name of calculatorLinkParamNames(route)) {
    params.add(name);
  }
  if (route === '/') params.add('q');
  return [...params];
}

/** A search longer than the app ever writes, which only fills the CDN cache. */
function isOverlongSearch(key: string, value: string): boolean {
  return key === 'q' && value.length > SITE_SEARCH_MAX_LENGTH;
}

/** Pathname the request asks for, parsed on the fixed origin. */
function requestedPathname(query: VercelRequest['query']): string {
  const path = singleValue(query.path) ?? '/';
  return new URL(path, 'https://dorkroom.art').pathname;
}

/**
 * True when `query` carries a key the requested route does not accept, an
 * overlong search, or an accepted key repeated (Vercel collapses `?film=a&film=b` into an
 * array-valued `query.film`, which is how a duplicate shows up here).
 */
function hasQueryIssue(query: VercelRequest['query']): boolean {
  const accepted = new Set(cardParams(requestedPathname(query)));
  return Object.entries(query).some(
    ([key, value]) =>
      !accepted.has(key) ||
      Array.isArray(value) ||
      isOverlongSearch(key, value ?? '')
  );
}

/**
 * Build the canonical public URL for a request, keeping only the requested
 * path and the card params present (the first value of a duplicate). Used to
 * redirect requests carrying unknown or duplicated params to a clean,
 * cacheable target rather than 400ing them (crawlers/link-preview bots often
 * arrive with tracking params like `utm_source` tacked on).
 */
function buildCanonicalUrl(query: VercelRequest['query']): string {
  const path = singleValue(query.path) ?? '/';
  // WHATWG URL lets a crafted `path` escape the base origin
  // (`//evil.com`, `https://evil.com`, `/\/evil.com`, `\\evil.com` all
  // resolve to https://evil.com/), and this endpoint is publicly
  // reachable — so this must not become an open redirect. Rebuild the
  // target by assigning the parsed *pathname* onto a fixed-origin URL:
  // the pathname setter can never change the host, unlike re-parsing
  // the pathname as a URL string (a pathname like `//evil.com`, reachable
  // via `path=/.//evil.com`, would be protocol-relative if re-parsed).
  const parsed = new URL(path, 'https://dorkroom.art');
  const url = new URL('https://dorkroom.art');
  url.pathname = parsed.pathname;

  const search = new URLSearchParams();
  for (const key of cardParams(parsed.pathname)) {
    if (key === 'path') continue;
    const raw = query[key];
    // Duplicated allowed param — keep the first value.
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value !== undefined && !isOverlongSearch(key, value)) {
      search.set(key, value);
    }
  }
  url.search = search.toString();

  return url.toString();
}

function extractMetadataQuery(
  params: URLSearchParams
): MetadataQuery | undefined {
  const film = params.get('film');
  const developer = params.get('developer');
  const recipe = params.get('recipe');
  const color = params.get('color');
  const iso = params.get('iso');
  const brand = params.get('brand');
  const status = params.get('status');
  const preset = params.get('preset');

  if (
    !film &&
    !developer &&
    !recipe &&
    !color &&
    !iso &&
    !brand &&
    !status &&
    !preset
  )
    return undefined;

  const query: MetadataQuery = {};
  if (film && SLUG_RE.test(film)) query.film = film;
  if (developer && SLUG_RE.test(developer)) query.developer = developer;
  if (recipe && UUID_RE.test(recipe)) query.recipe = recipe;
  if (color && COLOR_VALUES.has(color)) query.color = color;
  if (iso && ISO_RE.test(iso)) query.iso = iso;
  if (brand && BRAND_RE.test(brand)) query.brand = brand;
  if (status && STATUS_VALUES.has(status)) query.status = status;
  if (preset && PRESET_RE.test(preset)) query.preset = preset;

  return Object.keys(query).length > 0 ? query : undefined;
}

/**
 * Metadata for the requested page. A valid border `preset` keeps priority
 * (it predates calculator links). Otherwise a calculator link whose params
 * leave the calculator with a result gets its own title and card, and
 * anything else falls back to the route's metadata.
 */
function resolveMetadata(
  url: URL,
  query: MetadataQuery | undefined
): RouteMetadata {
  const route = normalizePath(url.pathname);
  const hasBorderPreset =
    route === '/border' &&
    query?.preset !== undefined &&
    decodeBorderPreset(query.preset) !== null;
  if (!hasBorderPreset) {
    const linkSearch: Record<string, string> = {};
    for (const name of calculatorLinkParamNames(route)) {
      const value = url.searchParams.get(name);
      if (value !== null) linkSearch[name] = value;
    }
    const share = readCalculatorShare(route, linkSearch);
    if (share) return getCalculatorShareMetadata(share);
  }
  return getRouteMetadata(url.pathname, query);
}

/**
 * Bot meta tag endpoint.
 *
 * Called via Vercel routing when a bot UA is detected.
 * Fetches the static index.html, rewrites meta tags for the requested path,
 * and returns the modified HTML.
 */
async function renderMeta(
  req: VercelRequest,
  res: VercelResponse,
  ctx: HandlerContext
): Promise<void> {
  if (hasQueryIssue(req.query)) {
    // Unknown/duplicated params never change the rendered card, so redirect
    // crawlers to the canonical URL (dropping the junk) instead of 400ing —
    // shared links routinely carry tracking params like utm_source, and a
    // hard failure would break their previews. The redirect itself is
    // cheaply cached; the crawler re-requests the clean URL and gets a 200.
    const canonicalUrl = buildCanonicalUrl(req.query);
    ctx.setCacheControl('public, s-maxage=86400');
    res.redirect(308, canonicalUrl);
    return;
  }

  const path = singleValue(req.query.path) ?? '/';
  const url = new URL(path, 'https://dorkroom.art');

  // Merge any query params from the original URL
  for (const key of cardParams(url.pathname)) {
    if (key === 'path') continue;
    const value = singleValue(req.query[key]);
    if (value !== undefined) url.searchParams.set(key, value);
  }

  const isKnownRoute = isKnownRoutePath(url.pathname);
  const query = extractMetadataQuery(url.searchParams);
  const meta = resolveMetadata(url, query);
  const safeTitle = escapeHtml(meta.title);
  const safeDescription = escapeHtml(meta.description);
  const safeUrl = escapeHtml(meta.url);
  const safeOgImageUrl = escapeHtml(meta.ogImageUrl);

  // Fetch the static index.html from origin
  const originResponse = await fetch('https://dorkroom.art/', {
    headers: { 'x-bypass-meta': '1' },
  });

  // fetch() resolves (does not reject) on HTTP 4xx/5xx. Injecting meta tags
  // into an origin error payload would emit a broken card, so fail fast with a
  // bad-gateway instead of rewriting an error page as if it were the document.
  if (!originResponse.ok) {
    res.status(502).send('Failed to fetch origin document');
    return;
  }

  let html = await originResponse.text();

  if (!isKnownRoute) {
    // The SPA's `$` catch-all renders "not found" for this path, but the
    // origin answers it with a 200. Mirror the real outcome for crawlers: a
    // 404, noindex, and no canonical, so typo or spam-linked URLs are not
    // indexed as thin duplicates of the home page.
    html = html.replace(
      /<title>[^<]*<\/title>/,
      () => `<title>Page Not Found - ${SITE_NAME}</title>`
    );
    html = html.replace(
      '</head>',
      () => '    <meta name="robots" content="noindex" />\n  </head>'
    );
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('x-robots-tag', 'noindex');
    ctx.setCacheControl('public, s-maxage=3600');
    res.status(404).send(html);
    return;
  }

  // Replace <title>. A function replacer is used for every substitution
  // below — a string replacer interprets `$&`, `$``, `$'`, `$$`, `$n` in the
  // *replacement*, and a decoded/escaped value can legitimately contain
  // those two-character sequences (e.g. a border preset name with a `$` next
  // to a backtick), which would splice arbitrary surrounding document text
  // into the output. A function replacer treats its return value as a
  // literal string, so no such interpolation happens.
  html = html.replace(
    /<title>[^<]*<\/title>/,
    () => `<title>${safeTitle}</title>`
  );

  // Replace meta description
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    () => `<meta name="description" content="${safeDescription}" />`
  );

  // Replace existing OG and Twitter tags
  const replacements: [RegExp, () => string][] = [
    [
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      () => `<meta property="og:title" content="${safeTitle}" />`,
    ],
    [
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      () => `<meta property="og:description" content="${safeDescription}" />`,
    ],
    [
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
      () => `<meta property="og:url" content="${safeUrl}" />`,
    ],
    [
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
      () => `<meta property="og:image" content="${safeOgImageUrl}" />`,
    ],
    [
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
      () => `<meta name="twitter:title" content="${safeTitle}" />`,
    ],
    [
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
      () => `<meta name="twitter:description" content="${safeDescription}" />`,
    ],
    [
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
      () => `<meta name="twitter:image" content="${safeOgImageUrl}" />`,
    ],
  ];

  for (const [pattern, replacement] of replacements) {
    html = html.replace(pattern, replacement);
  }

  // Inject canonical URL before </head>
  html = html.replace(
    '</head>',
    () => `    <link rel="canonical" href="${safeUrl}" />\n  </head>`
  );

  res.setHeader('content-type', 'text/html; charset=utf-8');
  ctx.setCacheControl('public, s-maxage=86400, stale-while-revalidate=3600');
  res.status(200).send(html);
}

/**
 * Crawlers fetch with GET, and some probe with HEAD first, so both are served;
 * anything else is a 405 from the envelope.
 */
export default withEnvelope(
  { name: 'meta', methods: ['GET', 'HEAD'], cors: 'none' },
  renderMeta
);
