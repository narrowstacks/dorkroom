/**
 * Generate OG image previews locally.
 * Usage: bun run scripts/preview-og.tsx
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'og-previews');

// Import the handler — fetches real data from https://dorkroom.art/api/*
const { default: handler } = await import('../api/og');

const previews = [
  { name: 'home', params: { route: '/' } },
  { name: 'border-calculator', params: { route: '/border' } },
  { name: 'resize-calculator', params: { route: '/resize' } },
  { name: 'reciprocity-calculator', params: { route: '/reciprocity' } },
  { name: 'stops-calculator', params: { route: '/stops' } },
  { name: 'mat-calculator', params: { route: '/mat' } },
  { name: 'negative-inverter', params: { route: '/negative-inverter' } },
  { name: 'scan', params: { route: '/scan' } },
  { name: 'exposure-calculator', params: { route: '/exposure' } },
  { name: 'lens-equivalency', params: { route: '/lenses' } },
  { name: 'development-recipes', params: { route: '/development' } },
  { name: 'film-database', params: { route: '/films' } },
  { name: 'docs', params: { route: '/docs' } },
  { name: 'privacy', params: { route: '/privacy' } },
  { name: 'settings', params: { route: '/settings' } },
  {
    name: 'film-detail',
    params: { route: '/films', film: 'adox-chs-100-ii' },
  },
  {
    name: 'recipe-film-only',
    params: { route: '/development', film: 'kodak-tri-x-400' },
  },
  {
    name: 'recipe-developer-only',
    params: { route: '/development', developer: 'ilford-perceptol' },
  },
  {
    name: 'recipe-film-and-developer',
    params: {
      route: '/development',
      film: 'ilford-delta-100',
      developer: 'kodak-hc-110',
    },
  },
  {
    name: 'recipe-specific',
    params: {
      route: '/development',
      film: 'cinestill-bwxx-double-x',
      developer: 'ilford-perceptol',
      recipe: 'ece4fc48-24ba-4e16-813b-334e6e76a9b6',
    },
  },
  // Film filter cards
  { name: 'filter-color-bw', params: { route: '/films', color: 'bw' } },
  { name: 'filter-color-slide', params: { route: '/films', color: 'slide' } },
  { name: 'filter-brand-kodak', params: { route: '/films', brand: 'Kodak' } },
  { name: 'filter-iso-400', params: { route: '/films', iso: '400' } },
  {
    name: 'filter-bw-kodak',
    params: { route: '/films', color: 'bw', brand: 'Kodak' },
  },
  {
    name: 'filter-status-active',
    params: { route: '/films', status: 'active' },
  },
  {
    name: 'filter-status-discontinued',
    params: { route: '/films', status: 'discontinued' },
  },
  {
    name: 'filter-bw-active',
    params: { route: '/films', color: 'bw', status: 'active' },
  },
  {
    name: 'filter-full-combo',
    params: {
      route: '/films',
      color: 'bw',
      brand: 'Kodak',
      iso: '400',
      status: 'active',
    },
  },
  // Border preset cards
  {
    name: 'border-preset-default',
    params: {
      route: '/border',
      // 35mm on 8x10, landscape, minBorder=0.5
      preset: 'MzVtbSUyMG9uJTIwOHgxMCUyQyUyMDZ4OWluLTAtMi01MC0wLTEwMDAwLTg',
    },
  },
  {
    name: 'border-preset-square',
    params: {
      route: '/border',
      // Square on 11x14, minBorder=0.5
      preset: 'U3F1YXJlJTIwb24lMjAxMXgxNC00LTMtNTAtMC0xMDAwMC0w',
    },
  },
  // Shared calculator link cards (params as the calculators' links build them)
  {
    name: 'share-border',
    params: { route: '/border', paper: '8x10', ratio: '3:2', border: '0.5' },
  },
  {
    name: 'share-border-custom',
    params: {
      route: '/border',
      paper: 'custom',
      paperW: '9.5',
      paperH: '12',
      ratio: '1:1',
      border: '1',
      offsetH: '-1',
    },
  },
  {
    name: 'share-lens',
    params: {
      route: '/lenses',
      focal: '80',
      from: 'film-6x6',
      to: 'full-frame',
    },
  },
  {
    name: 'share-lens-large-format',
    params: {
      route: '/lenses',
      focal: '150',
      from: 'film-4x5',
      to: 'micro-four-thirds',
    },
  },
  {
    name: 'share-resize',
    params: {
      route: '/resize',
      fromW: '8',
      fromL: '10',
      toW: '11',
      toL: '14',
      time: '12',
    },
  },
  {
    name: 'share-resize-height',
    params: {
      route: '/resize',
      height: 'true',
      fromH: '20',
      toH: '30',
      time: '10',
    },
  },
  {
    name: 'share-mat',
    params: {
      route: '/mat',
      outerW: '16',
      outerH: '20',
      top: '3',
      bottom: '3 1/2',
      left: '2 3/4',
      right: '2 3/4',
      artW: '11',
      artH: '14',
      reveal: '1/4',
    },
  },
  {
    name: 'share-mat-no-art',
    params: {
      route: '/mat',
      outerW: '11',
      outerH: '14',
      top: '2',
      bottom: '2 1/2',
      left: '2',
      right: '2',
      artW: '',
      artH: '',
    },
  },
  {
    name: 'share-stops',
    params: { route: '/stops', time: '12', stops: '1.5' },
  },
  {
    name: 'share-reciprocity',
    params: { route: '/reciprocity', film: 'hp5', time: '1m30s' },
  },
  {
    name: 'share-exposure',
    params: {
      route: '/exposure',
      aperture: '16',
      shutter: '1/125',
      iso: '100',
    },
  },
];

await mkdir(outDir, { recursive: true });

const args = process.argv.slice(2);
const selected =
  args.length > 0 ? previews.filter((p) => args.includes(p.name)) : previews;

if (args.length > 0 && selected.length === 0) {
  console.error(`No matching previews for: ${args.join(', ')}`);
  console.error(`Available: ${previews.map((p) => p.name).join(', ')}`);
  process.exit(1);
}

async function generatePreview({
  name,
  params,
}: {
  name: string;
  params: Record<string, string>;
}): Promise<void> {
  const url = new URL('https://dorkroom.art/api/og');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  console.log(`Generating ${name}...`);
  const response = await handler(new Request(url.toString()));
  const buffer = Buffer.from(await response.arrayBuffer());
  const filePath = join(outDir, `${name}.png`);
  await writeFile(filePath, buffer);
  console.log(`  → ${filePath}`);
}

// Previews are independent (each writes a distinct file); run concurrently.
await Promise.all(selected.map(generatePreview));

console.log('\nDone! Preview images saved to og-previews/');
