import { describe, expect, it } from 'vitest';
import { DIRECTION_COLOR, selectionTint } from '@/theme/accents';
import { parseColor } from '@/theme/safelight';
import { NORMAL_VAR_VALUES } from '@/theme/safelight-tokens';
import {
  CELL_FILL,
  INACTIVE_ON_PILL,
  PANEL_FILL,
  PILL_FILL,
  UNDER_ON_PANEL,
} from './over-video';

type Rgb = [number, number, number];

/** `colour` painted over an opaque `under`. */
function paint(colour: string, under: Rgb): Rgb {
  const parsed = parseColor(colour);
  if (parsed === null) throw new Error(`unparseable colour: ${colour}`);
  const [r, g, b, a] = parsed;
  const mix = (top: number, below: number) => top * a + below * (1 - a);
  return [mix(r, under[0]), mix(g, under[1]), mix(b, under[2])];
}

/** WCAG 2.x relative luminance. */
function luminance([r, g, b]: Rgb): number {
  const linear = (level: number) => {
    const c = level / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(text: string, background: Rgb): number {
  const [hi, lo] = [
    luminance(paint(text, background)),
    luminance(background),
  ].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SCENES: [string, Rgb][] = [
  ['white', [255, 255, 255]],
  ['black', [0, 0, 0]],
];
const ink = (name: string): string => {
  const value = new Map(Object.entries(NORMAL_VAR_VALUES)).get(`--sl-${name}`);
  if (value === undefined) throw new Error(`no token ${name}`);
  return value;
};

describe.each(SCENES)('Meter text over a %s scene', (_name, scene) => {
  const pill = paint(PILL_FILL, scene);
  const panel = paint(PANEL_FILL, scene);
  const cell = paint(CELL_FILL, panel);
  const lockedCell = paint(selectionTint('yellow').backgroundColor, panel);

  it.each([
    ['pill label', '#ffffff', pill],
    ['locked EI label', '#facc15', pill],
    ['metering icon, not selected', INACTIVE_ON_PILL, pill],
    ['priority label', ink('ink-80'), panel],
    ['out of range', '#fbbf24', panel],
    ['caption', ink('ink-80'), cell],
    ['caption, ISO locked', ink('ink-80'), lockedCell],
    ['set value', '#ffffff', cell],
    ['solved value', '#fde047', cell],
    ['exact stop and drag hint', ink('ink-70'), cell],
    ['over', DIRECTION_COLOR.up, cell],
    ['under', UNDER_ON_PANEL, cell],
  ])('%s keeps 4.5:1', (_label, text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });
});
