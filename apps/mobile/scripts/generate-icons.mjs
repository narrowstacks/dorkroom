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

/**
 * The Border screen's own drawing (`border-drawing.tsx`) with a real result: a
 * 3:2 image on 8x10 paper with a half-inch minimum border is 9 by 6 inches, so
 * the blades go to 9 and 6. One inch is `inch` pixels.
 */
function borderResult({ x, y, inch }) {
  const [paperW, paperH, printW, printH] = [10, 8, 9, 6].map((n) => n * inch);
  const left = (paperW - printW) / 2;
  const top = (paperH - printH) / 2;
  const [right, bottom] = [left + printW, top + printH];
  const [midX, midY] = [paperW / 2, paperH / 2];
  const strip = 5;
  const tick = 34;
  const tag = (cx, cy, w, h) =>
    `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="7" fill="#111113"/>`;
  const reading = (cx, cy, text) =>
    `<text x="${cx}" y="${cy + 7}" text-anchor="middle" fill="#ffffff" font-size="20" font-weight="600">${text}</text>`;
  // Points up; turned for the other sides.
  const arrow = (cx, cy, turn) =>
    `<path d="M0 6V-6M-4 -2L0 -6L4 -2" transform="translate(${cx} ${cy}) rotate(${turn})" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  return (
    `<g transform="translate(${x} ${y})">` +
    `<rect width="${paperW}" height="${paperH}" rx="9" fill="#232326"/>` +
    // The paper the top and bottom blades leave uncovered.
    `<path d="M${left} 0H${right}V${strip}H${left}ZM${left} ${paperH - strip}H${right}V${paperH}H${left}Z" fill="#a3a3a3"/>` +
    `<rect x="${left}" y="${top}" width="${printW}" height="${printH}" fill="#48484b"/>` +
    `<path d="M${left} ${midY - tick / 2}v${tick}M${right} ${midY - tick / 2}v${tick}M${midX - tick / 2} ${top}h${tick}M${midX - tick / 2} ${bottom}h${tick}" stroke="#fb7185" stroke-width="4" stroke-linecap="round"/>` +
    tag(left + 46, midY, 66, 34) +
    arrow(left + 28, midY, -90) +
    reading(left + 55, midY, '9″') +
    tag(right - 46, midY, 66, 34) +
    reading(right - 55, midY, '9″') +
    arrow(right - 28, midY, 90) +
    tag(midX, top + 38, 54, 54) +
    arrow(midX, top + 25, 0) +
    reading(midX, top + 49, '6″') +
    tag(midX, bottom - 38, 54, 54) +
    reading(midX, bottom - 49, '6″') +
    arrow(midX, bottom - 25, 180) +
    `<text x="${midX}" y="${paperH + 36}" text-anchor="middle" fill="#a1a1aa" font-size="19" font-weight="500">9″ × 6″ image on 8×10 paper</text>` +
    '</g>'
  );
}

const featureGraphic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 500">
<style>@font-face{font-family:Brand;src:url(data:font/woff2;base64,${font});font-weight:100 900}text{font-family:Brand}</style>
<defs><linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${DARK_GROUND[0]}"/><stop offset="1" stop-color="${DARK_GROUND[1]}"/></linearGradient></defs>
<rect width="1024" height="500" fill="url(#ground)"/>
<g transform="translate(116 238) scale(7) translate(-12 -12)">${mark(ON_DARK)}</g>
<text x="196" y="250" fill="#fafaf9" font-size="72" font-weight="750" letter-spacing="-1.5">Dorkroom</text>
<text x="199" y="300" font-size="25" font-weight="600"><tspan fill="#facc15">Meter it.</tspan><tspan fill="#2dd4bf" dx="8">Develop it.</tspan><tspan fill="#fb7185" dx="8">Print it.</tspan></text>
${borderResult({ x: 610, y: 88, inch: 36 })}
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
