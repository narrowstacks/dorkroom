import { describe, expect, it, vi } from 'vitest';
import { removeDust } from '../dust-removal';
import type { ScanImage } from '../types';

const WIDTH = 420;
const HEIGHT = 320;
const HOLDER = 20;
/** The film past the holder that is left alone with it. */
const MARGIN = 20;

/** Repeatable noise, about -1..1. */
function noiseSource(seed: number) {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
  return () => next() + next() - 1;
}

interface Scene {
  /** Share of light the dust lets through at a spot on the film. */
  dust?: (x: number, y: number) => number;
  /** The same as infrared sees it, when that differs. */
  infraredDust?: (x: number, y: number) => number;
  /** How much of red's density infrared sees. */
  leak?: number;
  /** Rows the infrared pass is late by. */
  late?: number;
  flat?: boolean;
  /** Light through the film, when it is not {@link filmLight}. */
  light?: (x: number, y: number) => number;
  /** Film grain in colour, as a share of its level. */
  grain?: number;
  /** Infrared noise, as a share of its level. */
  noise?: number;
  /** How much of the light a shadow of the holder takes, in both passes. */
  shadow?: (x: number, y: number) => number;
  seed?: number;
}

/** Light through the film alone: a dark half, a light half, and bars. */
function filmLight(x: number, y: number): number {
  if (x < 200) return 0.1;
  return x > 300 && x < 380 && Math.floor(y / 12) % 2 === 0 ? 0.2 : 0.4;
}

function scan({
  dust = () => 1,
  infraredDust = dust,
  leak = 0.035,
  late = 1,
  flat = false,
  light = flat ? () => 0.3 : filmLight,
  grain: filmGrain = 0.06,
  noise: infraredNoise = 0.008,
  shadow = () => 1,
  seed = 7,
}: Scene) {
  const colour = new Uint16Array(WIDTH * HEIGHT * 3);
  const truth = new Uint16Array(WIDTH * HEIGHT * 3);
  const infrared = new Uint16Array(WIDTH * HEIGHT * 3);
  const noise = noiseSource(seed);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const holder = x < HOLDER;
      const o = (y * WIDTH + x) * 3;
      const film = holder ? 0.02 : light(x, y) * shadow(x, y);
      const seen = holder ? 0.15 : light(x, y - late) ** leak * shadow(x, y);
      for (let c = 0; c < 3; c++) {
        const grain = 1 + filmGrain * noise();
        const clean = (film * grain * 65_535) / (c + 1);
        truth[o + c] = clean;
        colour[o + c] = clean * (holder ? 1 : dust(x, y));
        infrared[o + c] =
          seen *
          (holder ? 1 : infraredDust(x, y - late)) *
          63_500 *
          (1 + infraredNoise * noise());
      }
    }
  }
  const image = (rgb: Uint16Array<ArrayBuffer>): ScanImage => ({
    width: WIDTH,
    height: HEIGHT,
    dpi: 1800,
    rgb,
  });
  return {
    colour: image(colour),
    truth: image(truth),
    infrared: image(infrared),
  };
}

/** Round specks of different strength, a solid blob and a hair. */
function dirtAt(x: number, y: number): number {
  let through = 1;
  for (let k = 0; k < 60; k++) {
    const cx = 50 + ((k * 97) % 350);
    const cy = 15 + ((k * 61) % 290);
    const far = Math.hypot(x - cx, y - cy) / (1.5 + (k % 3) / 2);
    through *= 1 - (0.15 + (k % 5) * 0.1) * Math.exp(-far * far);
  }
  if (Math.hypot(x - 120, y - 150) < 8) through *= 0.03;
  if (Math.abs(x - 340 - 10 * Math.sin(y / 30)) < 1.5) through *= 0.1;
  return through;
}

/** {@link dirtAt} for the whole frame, worked out once. */
const dirtPlane = Float64Array.from({ length: WIDTH * HEIGHT }, (_, i) =>
  dirtAt(i % WIDTH, Math.floor(i / WIDTH))
);

const dirt = (x: number, y: number) =>
  x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT ? 1 : dirtPlane[y * WIDTH + x];

/** Root mean square difference in log light, over chosen pixels. */
function difference(
  a: ScanImage,
  b: ScanImage,
  chosen: (x: number, y: number) => boolean
): number {
  let sum = 0;
  let count = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = HOLDER + MARGIN; x < WIDTH; x++) {
      if (!chosen(x, y)) continue;
      const o = (y * WIDTH + x) * 3 + 1;
      sum += Math.log((a.rgb[o] + 1) / (b.rgb[o] + 1)) ** 2;
      count++;
    }
  }
  return Math.sqrt(sum / count);
}

/** `toEqual` takes seconds on arrays this long. */
const sameSamples = (a: Uint16Array, b: Uint16Array) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

describe('removeDust', () => {
  it('returns a clean frame byte for byte, leakage and holder included', async () => {
    const { colour, infrared } = scan({});
    const before = colour.rgb.slice();
    const result = await removeDust(colour, infrared);
    expect(result.repaired).toBe(0);
    expect(result.skipped).toBe(false);
    expect(sameSamples(result.image.rgb, before)).toBe(true);
  });

  it('leaves clean frames alone beside hard edges, whatever the noise', async () => {
    // Infrared two rows late and half a step off leaves leak along every edge.
    const light = (x: number, y: number) =>
      (x > 200 && y > 40 && (x + y) % 90 < 30) || x < 120 ? 0.04 : 0.45;
    for (const seed of [1, 2, 3]) {
      for (const noise of [0.004, 0.016]) {
        const { colour, infrared } = scan({
          light,
          noise,
          seed,
          leak: 0.07,
          late: 1.5,
        });
        const { image } = await removeDust(colour, infrared);
        expect(sameSamples(image.rgb, colour.rgb)).toBe(true);
      }
    }
  });

  it('leaves the rim of the holder alone, and still takes a hair there', async () => {
    // A slanted rim, nowhere 0.6 mm wide, at the right edge of the frame.
    const inRim = (x: number, y: number) =>
      y > 112 && y < 148 && x >= WIDTH - 9 + Math.abs(y - 130) / 5;
    const hair = (x: number, y: number) =>
      x > WIDTH - 40 && Math.abs(y - 230) < 2;
    const { colour, truth, infrared } = scan({
      shadow: (x, y) => (inRim(x, y) ? 0.1 : 1),
      dust: (x, y) => (hair(x, y) ? 0.1 : 1),
    });
    const { image } = await removeDust(colour, infrared);
    expect(difference(image, colour, (_, y) => y > 80 && y < 180)).toBe(0);
    expect(difference(colour, truth, hair)).toBeGreaterThan(2);
    expect(difference(image, truth, hair)).toBeLessThan(0.2);
  });

  it('does not take large dust on the densest tone for leak', async () => {
    // Lumps that fill whole blocks are all there is darker than the sky.
    const lump = (x: number, y: number) =>
      Math.hypot((x % 130) - 100, (y % 160) - 80) < 10;
    const speck = (x: number, y: number) =>
      Math.hypot((x % 130) - 60, (y % 80) - 40) < 2.5;
    const { colour, truth, infrared } = scan({
      light: (x) => (x < 260 ? 0.1 : 0.4),
      dust: (x, y) => (lump(x, y) ? 0.05 : speck(x, y) ? 0.4 : 1),
    });
    const { image, skipped } = await removeDust(colour, infrared);
    expect(skipped).toBe(false);
    expect(difference(colour, truth, speck)).toBeGreaterThan(0.8);
    expect(difference(image, truth, speck)).toBeLessThan(0.2);
    expect(difference(image, truth, lump)).toBeLessThan(0.3);
  });

  it('keeps thin strokes that run under specks', async () => {
    const stroke = (x: number) => x > 200 && x % 30 >= 12 && x % 30 < 17;
    const speck = (x: number, y: number) =>
      Math.hypot((x % 30) - 14, (y % 80) - 40) < 4;
    const { colour, truth, infrared } = scan({
      light: (x) => (stroke(x) ? 0.1 : 0.4),
      dust: (x, y) => (speck(x, y) ? 0.4 : 1),
    });
    const { image } = await removeDust(colour, infrared);
    const under = (x: number, y: number) => stroke(x) && speck(x, y);
    expect(difference(colour, truth, under)).toBeGreaterThan(0.8);
    expect(difference(image, truth, under)).toBeLessThan(0.25);
  });

  it('clears specks, a blob and a hair', async () => {
    const { colour, truth, infrared } = scan({ dust: dirt });
    const dusty = (x: number, y: number) => dirt(x, y) < 0.9;
    const result = await removeDust(colour, infrared);
    expect(result.skipped).toBe(false);
    expect(Math.abs(result.shift.x)).toBeLessThan(0.5);
    expect(Math.abs(result.shift.y - 1)).toBeLessThan(0.5);
    expect(difference(colour, truth, dusty)).toBeGreaterThan(0.8);
    expect(difference(result.image, truth, dusty)).toBeLessThan(0.15);
  });

  it('carries bars across a hair instead of blurring them', async () => {
    const { colour, infrared } = scan({ dust: dirt });
    const { image } = await removeDust(colour, infrared);
    const mean = (bar: number) => {
      let sum = 0;
      for (let y = bar * 12 + 4; y < bar * 12 + 8; y++) {
        const x = Math.round(340 + 10 * Math.sin(y / 30));
        sum += image.rgb[(y * WIDTH + x) * 3] / 65_535 / 4;
      }
      return sum;
    };
    for (const bar of [8, 12, 16]) {
      expect(mean(bar)).toBeLessThan(0.27);
      expect(mean(bar + 1)).toBeGreaterThan(0.33);
    }
  });

  it('changes neither its inputs, the holder nor clean film', async () => {
    const { colour, infrared } = scan({ dust: dirt });
    const colourBefore = colour.rgb.slice();
    const infraredBefore = infrared.rgb.slice();
    const { image, repaired } = await removeDust(colour, infrared);
    expect(sameSamples(colour.rgb, colourBefore)).toBe(true);
    expect(sameSamples(infrared.rgb, infraredBefore)).toBe(true);

    let changed = 0;
    let wrong = 0;
    for (let i = 0; i < WIDTH * HEIGHT; i++) {
      const same = [0, 1, 2].every(
        (c) => image.rgb[i * 3 + c] === colour.rgb[i * 3 + c]
      );
      if (same) continue;
      changed++;
      const x = i % WIDTH;
      const y = Math.floor(i / WIDTH);
      let near = false;
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          if (dirt(x + dx, y + dy) < 0.97) near = true;
        }
      }
      if (x < HOLDER || !near) wrong++;
    }
    expect(wrong).toBe(0);
    expect(repaired).toBeCloseTo(changed / (WIDTH * HEIGHT), 10);
  });

  it('repairs an even frame, where dust is all the detail there is', async () => {
    const { colour, truth, infrared } = scan({ dust: dirt, flat: true });
    const result = await removeDust(colour, infrared);
    expect(result.skipped).toBe(false);
    expect(
      difference(result.image, truth, (x, y) => dirt(x, y) < 0.9)
    ).toBeLessThan(0.15);
  });

  it('leaves no half-cleared specks on plain film', async () => {
    // Every sixth speck is far darker than infrared says.
    const core = (x: number, y: number) =>
      Math.hypot((x % 60) - 30, (y % 50) - 25) < 2.5;
    const misread = (x: number, y: number) =>
      (Math.floor(x / 60) + Math.floor(y / 50) * 7) % 6 === 0;
    const { colour, truth, infrared } = scan({
      flat: true,
      grain: 0.12,
      dust: (x, y) => (core(x, y) ? 0.2 : 1),
      infraredDust: (x, y) => (core(x, y) ? (misread(x, y) ? 0.6 : 0.3) : 1),
    });
    const { image } = await removeDust(colour, infrared);
    const hard = (x: number, y: number) => core(x, y) && misread(x, y);
    expect(difference(colour, truth, hard)).toBeGreaterThan(1.4);
    expect(difference(image, truth, hard)).toBeLessThan(0.1);
  });

  it('finds faint specks on plain film under infrared noise', async () => {
    const speck = (x: number, y: number) =>
      Math.exp(-((Math.hypot((x % 60) - 30, (y % 50) - 25) / 2.5) ** 2));
    const { colour, truth, infrared } = scan({
      flat: true,
      noise: 0.06,
      dust: (x, y) => 1 - 0.16 * speck(x, y),
      infraredDust: (x, y) => 1 - 0.04 * speck(x, y),
    });
    const { image } = await removeDust(colour, infrared);
    const core = (x: number, y: number) => speck(x, y) > 0.6;
    const before = difference(colour, truth, core);
    expect(difference(image, truth, core)).toBeLessThan(before * 0.3);
  });

  it('says so when the passes are too far apart to line up', async () => {
    const apart = scan({ dust: dirt, late: 20 });
    const result = await removeDust(apart.colour, apart.infrared);
    expect(result).toMatchObject({
      repaired: 0,
      skipped: false,
      misaligned: true,
    });
    expect(result.image).toBe(apart.colour);

    // Clean film has nothing to line up by, and nothing to report.
    const clean = scan({ flat: true });
    expect(await removeDust(clean.colour, clean.infrared)).toMatchObject({
      repaired: 0,
      misaligned: false,
    });
  });

  it('leaves film alone that blocks infrared itself', async () => {
    const { colour, infrared } = scan({ dust: dirt, leak: 0.9 });
    const result = await removeDust(colour, infrared);
    expect(result).toMatchObject({ repaired: 0, skipped: true });
    expect(result.image).toBe(colour);
  });

  it('leaves film alone that blocks a little infrared, such as part silver', async () => {
    const { colour, infrared } = scan({ leak: 0.15 });
    expect(await removeDust(colour, infrared)).toMatchObject({
      repaired: 0,
      skipped: true,
    });
  });

  it('calls a frame too dusty, not skipped, when much of it looks like dust', async () => {
    const { colour, infrared } = scan({
      dust: (x, y) => (x % 12 < 3 && y % 10 < 6 ? 0.6 : 1),
    });
    const result = await removeDust(colour, infrared);
    expect(result).toMatchObject({
      repaired: 0,
      skipped: false,
      tooDusty: true,
    });
  });

  it('reports progress that only grows, and stops when asked', async () => {
    const { colour, infrared } = scan({ dust: dirt });
    const seen: number[] = [];
    // A slow clock, so that every step reports.
    let time = 0;
    const clock = vi
      .spyOn(performance, 'now')
      .mockImplementation(() => (time += 31));
    await removeDust(colour, infrared, { onProgress: (f) => seen.push(f) });
    clock.mockRestore();
    expect(seen.length).toBeGreaterThan(100);
    expect(seen.at(-1)).toBe(1);
    expect(seen).toEqual(seen.toSorted((a, b) => a - b));

    const stop = new AbortController();
    stop.abort();
    await expect(
      removeDust(colour, infrared, { signal: stop.signal })
    ).rejects.toThrow(/abort/i);
  });

  it('refuses scans of different sizes', async () => {
    const { colour, infrared } = scan({});
    await expect(
      removeDust(colour, { ...infrared, width: WIDTH - 1 })
    ).rejects.toThrow(RangeError);
  });
});
