/**
 * The longest site search a home page address (`/?q=`) carries, in UTF-16
 * units. The web app cuts a longer one to this; the link preview endpoint
 * (`api/meta.ts`) redirects it away. Real queries are under 40.
 */
export const SITE_SEARCH_MAX_LENGTH = 200;
