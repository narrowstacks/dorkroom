import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TAG_COLOR,
  OFFICIAL_TAG_COLORS,
  TAG_FILL_ALPHA,
} from '@/components/development/recipe-format';
import { contrastOn } from '@/test/contrast';
import { ACCENT, type AccentColor, DIRECTION_COLOR } from './accents';
import { BACKDROP_COLOR } from './backdrop';
import { INK } from './ink';
import { resolveCommit, resolveSelectionTint } from './resolve-accent';
import { SAFELIGHT } from './safelight';
import {
  NORMAL_VAR_VALUES,
  SAFELIGHT_TOKENS,
  SAFELIGHT_VAR_VALUES,
} from './safelight-tokens';
import { withAlpha } from './with-alpha';

// WCAG 2.1 AA: 4.5:1 for text, 3:1 for a control's outline or a glyph.
const TEXT = 4.5;
const GRAPHIC = 3;

const TEXT_LEVELS = [
  '--sl-ink-80',
  '--sl-ink-70',
  '--sl-ink-60',
  '--sl-ink-55',
  '--sl-ink-50',
  '--sl-ink-45',
  '--sl-ink-40',
] as const;

const accents: AccentColor[] = ['yellow', 'teal', 'rose'];
const normal = (name: keyof typeof SAFELIGHT_TOKENS) =>
  SAFELIGHT_TOKENS[name].normal;
const SURFACE = normal('--sl-surface');

/** The panel behind a sheet (`BottomSheet`, `DetentSheet`). */
const SHEET = '#161618';
/** `GlassCard` where there is no glass, over black. */
const GLASS = ['#000000', 'rgba(28,28,30,0.94)'];

/**
 * A page at the glow's strength where content starts, just under the header:
 * the backdrop's 0.12 at the centre has faded to about half by there.
 */
const page = (glow: string) => [BACKDROP_COLOR, withAlpha(glow, 0.06)];

const PAGES: [string, string[]][] = [
  ['Home', page('#ffffff')],
  ['Shoot', page(ACCENT.yellow)],
  ['Develop', page(ACCENT.teal)],
  ['Print', page(ACCENT.rose)],
  ['a sheet', [SHEET]],
];

/** Every ground the app puts text on, lightest last in each group. */
const GROUNDS: [string, string[]][] = [
  ...PAGES.flatMap(([name, base]): [string, string[]][] => [
    [name, base],
    [`a surface on ${name}`, [...base, SURFACE]],
    [
      `a dim surface in a surface on ${name}`,
      [...base, SURFACE, normal('--sl-surface-dim')],
    ],
    [`a surface in a surface on ${name}`, [...base, SURFACE, SURFACE]],
  ]),
  ['the glass card', GLASS],
  ['a surface on the glass card', [...GLASS, SURFACE]],
];

describe('normal theme', () => {
  it.each(GROUNDS)('every text level reaches 4.5:1 on %s', (_name, ground) => {
    for (const level of TEXT_LEVELS) {
      expect(contrastOn(normal(level), ground), level).toBeGreaterThanOrEqual(
        TEXT
      );
    }
    expect(contrastOn(INK.hint, ground), 'placeholder').toBeGreaterThanOrEqual(
      TEXT
    );
    expect(contrastOn(normal('--sl-ok'), ground), 'ok').toBeGreaterThanOrEqual(
      TEXT
    );
  });

  it.each(GROUNDS)('chevrons reach 3:1 on %s', (_name, ground) => {
    expect(contrastOn(normal('--sl-ink-30'), ground)).toBeGreaterThanOrEqual(
      GRAPHIC
    );
  });

  it('each level is dimmer than the one above it', () => {
    const ratios = [...TEXT_LEVELS, '--sl-ink-30' as const].map((level) =>
      contrastOn(normal(level), [SHEET])
    );
    for (let i = 1; i < ratios.length; i++) {
      expect(ratios[i]).toBeLessThan(ratios[i - 1] ?? 0);
    }
  });

  it('the phase hues, as text, reach 4.5:1 on a surface in a surface', () => {
    for (const accent of accents) {
      const ground = [...page(ACCENT[accent]), SURFACE, SURFACE];
      expect(contrastOn(ACCENT[accent], ground), accent).toBeGreaterThanOrEqual(
        TEXT
      );
    }
    for (const accent of accents) {
      expect(
        contrastOn(ACCENT[accent], [SHEET, SURFACE]),
        `${accent} in a sheet`
      ).toBeGreaterThanOrEqual(TEXT);
      expect(
        contrastOn(ACCENT[accent], [...GLASS, SURFACE]),
        `${accent} on glass`
      ).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('destructive text is the rose, and passes wherever a surface is', () => {
    expect(normal('--sl-danger')).toBe(ACCENT.rose);
    for (const [name, base] of PAGES) {
      expect(
        contrastOn(normal('--sl-danger'), [...base, SURFACE]),
        name
      ).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('a selected control: its label reads on the tint, and its outline shows', () => {
    for (const accent of [...accents, null]) {
      const tint = resolveSelectionTint(accent, false);
      const hue = accent === null ? '#ffffff' : ACCENT[accent];
      for (const base of [
        [...page(hue), SURFACE, SURFACE],
        [SHEET, SURFACE],
        [...GLASS, SURFACE],
      ]) {
        expect(
          contrastOn(tint.color, [...base, tint.backgroundColor]),
          `${accent} label`
        ).toBeGreaterThanOrEqual(TEXT);
        expect(
          contrastOn(tint.borderColor, base),
          `${accent} outline`
        ).toBeGreaterThanOrEqual(GRAPHIC);
      }
    }
  });

  it('push and pull read on a recipe card', () => {
    for (const colour of Object.values(DIRECTION_COLOR)) {
      expect(
        contrastOn(colour, [...page(ACCENT.teal), SURFACE])
      ).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('every official-source pill reads on its own tint', () => {
    for (const hex of [...OFFICIAL_TAG_COLORS.values(), DEFAULT_TAG_COLOR]) {
      expect(
        contrastOn(hex, [
          ...page(ACCENT.teal),
          SURFACE,
          withAlpha(hex, TAG_FILL_ALPHA),
        ]),
        hex
      ).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('labels drawn on the paper in the Mat drawing', () => {
    expect(
      contrastOn(normal('--sl-paper-ink'), [normal('--sl-paper')])
    ).toBeGreaterThanOrEqual(TEXT);
  });
});

describe('safelight theme', () => {
  const red = (name: string) => {
    const value = SAFELIGHT_VAR_VALUES[name];
    if (value === undefined) throw new Error(`no token ${name}`);
    return value;
  };
  /** Black, or the faint wash behind an idle row: no surface is filled. */
  const grounds: [string, string[]][] = [
    ['black', [SAFELIGHT.background]],
    ['the wash', [SAFELIGHT.wash]],
  ];

  it.each(grounds)('every text level reaches 4.5:1 on %s', (_name, ground) => {
    for (const level of [...TEXT_LEVELS, '--sl-ok', '--sl-danger']) {
      expect(contrastOn(red(level), ground), level).toBeGreaterThanOrEqual(
        TEXT
      );
    }
    for (const ink of [
      SAFELIGHT.text,
      SAFELIGHT.textSecondary,
      SAFELIGHT.textTertiary,
    ]) {
      expect(contrastOn(ink, ground), ink).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('chevrons and a selected outline reach 3:1 on black', () => {
    for (const ink of [red('--sl-ink-30'), SAFELIGHT.outlineSelected]) {
      expect(contrastOn(ink, [SAFELIGHT.background])).toBeGreaterThanOrEqual(
        GRAPHIC
      );
    }
  });

  it('text on a selected chip, a commit button and the paper reaches 4.5:1', () => {
    const tint = resolveSelectionTint('rose', true);
    const commit = resolveCommit('rose', true);
    expect(contrastOn(tint.color, [tint.backgroundColor])).toBeGreaterThan(
      TEXT
    );
    expect(
      contrastOn(commit.ink, [String(commit.fill.backgroundColor)])
    ).toBeGreaterThan(TEXT);
    expect(
      contrastOn(red('--sl-paper-ink'), [red('--sl-paper')])
    ).toBeGreaterThan(TEXT);
  });
});

it('the two themes define the same tokens', () => {
  expect(Object.keys(NORMAL_VAR_VALUES)).toEqual(
    Object.keys(SAFELIGHT_VAR_VALUES)
  );
});
