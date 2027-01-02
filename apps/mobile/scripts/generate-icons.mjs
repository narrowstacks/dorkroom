// Renders every app icon, the launch-screen mark and the Play Store artwork
// from one drawing, assets/brand/mark.svg.
//
// Run from apps/mobile: `node scripts/generate-icons.mjs`. It needs Playwright
// with a Chromium, which this repo does not install: point PLAYWRIGHT at the
// package folder and CHROMIUM at a browser if they are not found by default,
// e.g. `PLAYWRIGHT=/path/to/node_modules/playwright node scripts/...`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');

const source = readFileSync(join(ROOT, 'assets/brand/mark.svg'), 'utf8');

/** The drawing inside one named group of mark.svg. */
function layer(id) {
  const match = new RegExp(`<g id="${id}"[^>]*>([\\s\\S]*?)</g>`).exec(source);
  if (!match) throw new Error(`mark.svg has no <g id="${id}">`);
  return match[1].trim();
}

const LAYERS = {
  liquid: layer('liquid'),
  bubbles: layer('bubbles'),
  glass: layer('glass'),
};

/** The mark on its 24-unit grid, in the given colours. */
const mark = ({ glass, liquid }) =>
  `<g fill="${liquid}">${LAYERS.liquid}${LAYERS.bubbles}</g>` +
  `<g fill="none" stroke="${glass}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LAYERS.glass}</g>`;

/** A square drawing with the mark centred, `scale` pixels per grid unit at 1024. */
const square = ({ scale, colors, ground }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">` +
  (ground
    ? `<defs><linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${ground[0]}"/><stop offset="1" stop-color="${ground[1]}"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#ground)"/>`
    : '') +
  (colors
    ? `<g transform="translate(512 512) scale(${scale}) translate(-12 -12)">${mark(colors)}</g>`
    : '') +
  '</svg>';

const WHITE = '#ffffff';
// The brand rose (#e11d48), a touch lighter at the top.
const ROSE_GROUND = ['#f43f5e', '#be123c'];
const DARK_GROUND = ['#1c1c1f', '#0b0b0c'];
const ON_ROSE = { glass: WHITE, liquid: WHITE };
const ON_DARK = { glass: '#fafaf9', liquid: '#fb7185' };

const ICON_SCALE = 32;
// Android masks an adaptive icon to any shape; only a circle 66/108 of its
// width is always shown. The mark's far corner is 12.8 units from its centre,
// so 24 keeps it inside (306 of 313 pixels).
const ADAPTIVE_SCALE = 24;

const font = readFileSync(
  require.resolve(
    '@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2',
    { paths: [join(ROOT, '../dorkroom')] }
  )
).toString('base64');

const featureGraphic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 500">
<style>@font-face{font-family:Brand;src:url(data:font/woff2;base64,${font});font-weight:100 900}text{font-family:Brand}</style>
<defs><linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${DARK_GROUND[0]}"/><stop offset="1" stop-color="${DARK_GROUND[1]}"/></linearGradient></defs>
<rect width="1024" height="500" fill="url(#ground)"/>
<path d="M0 404c110-44 226-42 340 0s236 44 346 6 220-46 338-8V500H0Z" fill="#e11d48"/>
<circle cx="912" cy="322" r="20" fill="#fb7185"/><circle cx="960" cy="250" r="12" fill="#fb7185"/><circle cx="922" cy="196" r="8" fill="#fb7185"/>
<g transform="translate(206 214) scale(12.5) translate(-12 -12)">${mark(ON_DARK)}</g>
<text x="350" y="216" fill="#fafaf9" font-size="92" font-weight="750" letter-spacing="-2">Dorkroom</text>
<text x="354" y="284" font-size="36" font-weight="600"><tspan fill="#facc15">Meter it.</tspan><tspan fill="#2dd4bf" dx="12">Develop it.</tspan><tspan fill="#fb7185" dx="12">Print it.</tspan></text>
</svg>`;

const OUTPUTS = [
  // iOS: full-bleed squares; the system cuts the corners.
  {
    file: 'assets/icon/ios-light.png',
    size: [1024, 1024],
    svg: square({ scale: ICON_SCALE, colors: ON_ROSE, ground: ROSE_GROUND }),
  },
  {
    file: 'assets/icon/ios-dark.png',
    size: [1024, 1024],
    svg: square({ scale: ICON_SCALE, colors: ON_DARK, ground: DARK_GROUND }),
  },
  // iOS colours the tinted icon from its brightness, so it is greys on black.
  {
    file: 'assets/icon/ios-tinted.png',
    size: [1024, 1024],
    svg: square({
      scale: ICON_SCALE,
      colors: { glass: WHITE, liquid: '#a8a8a8' },
      ground: ['#1f1f1f', '#000000'],
    }),
  },
  // Android adaptive icon: a foreground, a background and a one-colour mask.
  {
    file: 'assets/icon/android-foreground.png',
    size: [1024, 1024],
    clear: true,
    svg: square({ scale: ADAPTIVE_SCALE, colors: ON_ROSE }),
  },
  {
    file: 'assets/icon/android-background.png',
    size: [1024, 1024],
    svg: square({ ground: ROSE_GROUND }),
  },
  {
    file: 'assets/icon/android-monochrome.png',
    size: [1024, 1024],
    clear: true,
    svg: square({ scale: ADAPTIVE_SCALE, colors: ON_ROSE }),
  },
  // Status bar icon: Android uses only its transparency.
  {
    file: 'assets/icon/android-notification.png',
    size: [96, 96],
    clear: true,
    svg: square({ scale: 42, colors: ON_ROSE }),
  },
  {
    file: 'assets/icon/splash.png',
    size: [1024, 1024],
    clear: true,
    svg: square({ scale: 44, colors: ON_DARK }),
  },
  {
    file: 'store/play/icon.png',
    size: [512, 512],
    svg: square({ scale: ICON_SCALE, colors: ON_ROSE, ground: ROSE_GROUND }),
  },
  {
    file: 'store/play/feature-graphic.png',
    size: [1024, 500],
    svg: featureGraphic,
  },
];

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}
);
try {
  const draw = async ({ file, size, svg, clear = false }) => {
    const [width, height] = size;
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:${width}px;height:${height}px}</style>${svg}`
    );
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ omitBackground: clear });
    await page.close();
    const path = join(ROOT, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, png);
    console.log(`${file} ${width}x${height} ${png.length} bytes`);
  };
  await Promise.all(OUTPUTS.map(draw));
} finally {
  await browser.close();
}
