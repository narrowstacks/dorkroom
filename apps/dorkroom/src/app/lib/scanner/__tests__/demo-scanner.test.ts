import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDemoScanner } from '../demo-scanner';
import type { ScanPhase } from '../types';

const SHIPPED = resolve(
  import.meta.dirname,
  '../../../../../public/scanner/opticfilm-8200i-600dpi.bin'
);

beforeEach(() => {
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    body: new Blob([readFileSync(SHIPPED)]).stream(),
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('plays the recorded scan in five to six seconds', async () => {
  const scanner = await openDemoScanner();
  vi.useFakeTimers();
  const began = new Map<ScanPhase, number>();
  const start = performance.now();
  const scan = scanner
    .scan({
      dpi: 600,
      onProgress: ({ phase }) => {
        if (!began.has(phase)) began.set(phase, performance.now() - start);
      },
    })
    .then((image) => ({ image, took: performance.now() - start }));
  await vi.advanceTimersByTimeAsync(10_000);
  const { image, took } = await scan;

  expect([image.width, image.height]).toEqual([864, 601]);
  expect(took).toBeGreaterThan(5000);
  expect(took).toBeLessThan(6000);
  expect(began.get('scanning')).toBeGreaterThan(900);
  expect(began.get('returning')).toBeGreaterThan(4800);
});

it.each([
  ['while the lamp is measured', 300],
  ['while the picture is read', 3000],
])('stops when asked %s', async (_when, after) => {
  const scanner = await openDemoScanner();
  vi.useFakeTimers();
  const stop = new AbortController();
  const ended = scanner
    .scan({ dpi: 600, signal: stop.signal })
    .catch((cause: unknown) => cause);
  await vi.advanceTimersByTimeAsync(after);
  stop.abort();
  await vi.advanceTimersByTimeAsync(3000);
  expect(await ended).toMatchObject({ name: 'AbortError' });
});
