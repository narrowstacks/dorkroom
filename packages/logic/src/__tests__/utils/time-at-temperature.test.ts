import type { Combination, Developer, Film } from '@dorkroom/api';
import { describe, expect, it } from 'vitest';
import {
  ILFORD_CHART_ROWS,
  ILFORD_CHART_TEMPERATURES,
} from '../../constants/ilford-temperature-chart';
import type { DevelopmentCombinationView } from '../../types/development-recipe-view';
import { buildRecipeIndex } from '../../utils/recipe-selection';
import {
  chartTimeAt,
  convertEnteredTemperature,
  enteredTemperatureToCelsius,
  getCalculationSource,
  getTimeAtTemperature,
  isChartDeveloper,
} from '../../utils/time-at-temperature';

const T = '2026-01-01T00:00:00.000Z';

const film: Film = {
  id: 1,
  uuid: 'film-uuid',
  slug: 'hp5',
  brand: 'Ilford',
  name: 'HP5 Plus',
  colorType: 'bw',
  isoSpeed: 400,
  grainStructure: null,
  description: '',
  manufacturerNotes: null,
  reciprocityFailure: null,
  discontinued: false,
  staticImageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  aliases: [],
  baseFilmSlug: null,
  dateAdded: T,
  createdAt: T,
  updatedAt: T,
};

const developer: Developer = {
  id: 1,
  uuid: 'dev-uuid',
  slug: 'ddx',
  name: 'DD-X',
  manufacturer: 'Ilford',
  type: 'concentrate',
  description: 'A black and white film developer.',
  filmOrPaper: true,
  dilutions: [],
  mixingInstructions: null,
  storageRequirements: null,
  safetyNotes: null,
  imageCredit: null,
  imageSourceUrl: null,
  notes: null,
  createdAt: T,
  updatedAt: T,
};

const make = (
  uuid: string,
  temperatureC: number,
  timeMinutes: number,
  overrides: Partial<Combination> = {},
  view: Partial<DevelopmentCombinationView> = {}
): DevelopmentCombinationView => ({
  combination: {
    id: 1,
    uuid,
    name: uuid,
    filmStockId: 'hp5',
    filmSlug: 'hp5',
    developerId: 'dev-uuid',
    developerSlug: 'ddx',
    shootingIso: 400,
    dilutionId: null,
    customDilution: '1+4',
    temperatureC,
    temperatureF: Math.round((temperatureC * 1.8 + 32) * 10) / 10,
    timeMinutes,
    agitationMethod: '',
    agitationSchedule: null,
    pushPull: 0,
    tags: [],
    notes: null,
    infoSource: null,
    createdAt: T,
    updatedAt: T,
    ...overrides,
  },
  film,
  developer,
  source: 'api',
  ...view,
});

const sourceFor = (
  views: DevelopmentCombinationView[],
  { films = [film], developers = [developer] } = {}
) => getCalculationSource(buildRecipeIndex(views, films, developers), views[0]);

const at = (
  views: DevelopmentCombinationView[],
  value: number,
  unit: 'celsius' | 'fahrenheit' = 'celsius'
) => getTimeAtTemperature(sourceFor(views), { value, unit });

const seconds = (time: string | null) => {
  if (time === null) return null;
  const [m, s] = time.split(':').map(Number);
  return m * 60 + s;
};

describe('the Ilford chart as copied', () => {
  const rows = ILFORD_CHART_ROWS.map((row) => row.map(seconds));

  it('has 43 rows from 4:00 to 25:00 at 20°C in 30 second steps', () => {
    expect(rows.map((row) => row[2])).toEqual(
      Array.from({ length: 43 }, (_, i) => 240 + i * 30)
    );
    expect(rows.every((row) => row.length === 8)).toBe(true);
  });

  it('is blank only for the first 4 rows at 25°C and 5 at 27°C', () => {
    const blanks = ILFORD_CHART_TEMPERATURES.map((_, column) =>
      rows.flatMap((row, i) => (row[column] === null ? [i] : []))
    );
    expect(blanks).toEqual([
      [],
      [],
      [],
      [],
      [],
      [],
      [0, 1, 2, 3],
      [0, 1, 2, 3, 4],
    ]);
  });

  it('never gets shorter down a column, nor longer as it gets warmer', () => {
    for (const [i, row] of rows.entries()) {
      for (const [column, time] of row.entries()) {
        if (time === null) continue;
        expect(time % 15).toBe(0);
        const above = rows[i - 1]?.[column];
        if (above != null) expect(time).toBeGreaterThanOrEqual(above);
        const cooler = row[column - 1];
        if (cooler != null) expect(time).toBeLessThan(cooler);
      }
    }
  });

  it('keeps each column close to one share of the 20°C time', () => {
    // A slip that stays in order still shows as a ratio out of line.
    for (const column of ILFORD_CHART_TEMPERATURES.keys()) {
      const ratios = rows.flatMap((row) => {
        const time = row[column];
        return time === null ? [] : [time / (row[2] ?? 1)];
      });
      expect(Math.max(...ratios) - Math.min(...ratios)).toBeLessThan(0.1);
    }
  });
});

describe('chartTimeAt', () => {
  it("gives the chart's own example: 8:00 at 20°C is 5:30 at 24°C", () => {
    expect(chartTimeAt(8, 24)).toEqual({ kind: 'time', timeMinutes: 5.5 });
  });

  it('returns every printed cell exactly', () => {
    for (const row of ILFORD_CHART_ROWS) {
      const base = (seconds(row[2]) ?? 0) / 60;
      for (const [i, { celsius }] of ILFORD_CHART_TEMPERATURES.entries()) {
        const printed = seconds(row[i]);
        expect(chartTimeAt(base, celsius)).toEqual(
          printed === null
            ? { kind: 'declined', reason: 'chart-blank' }
            : { kind: 'time', timeMinutes: printed / 60 }
        );
      }
    }
  });

  it('interpolates between columns and rows, to 15 seconds', () => {
    // 22°C 6:30, 24°C 5:30.
    expect(chartTimeAt(8, 23)).toEqual({ kind: 'time', timeMinutes: 6 });
    // 24°C: 5:30 for 8:00, 6:00 for 8:30.
    expect(chartTimeAt(8.25, 24)).toEqual({ kind: 'time', timeMinutes: 5.75 });
    // 6:20, a time published in seconds.
    expect(chartTimeAt(6.333333, 22)).toEqual({
      kind: 'time',
      timeMinutes: 5.25,
    });
  });

  it('gives no time when a cell it needs is blank', () => {
    const blank = { kind: 'declined', reason: 'chart-blank' };
    expect(chartTimeAt(5, 24.5)).toEqual(blank);
    expect(chartTimeAt(5.75, 25)).toEqual(blank);
    expect(chartTimeAt(6, 26)).toEqual(blank);
    expect(chartTimeAt(5, 24).kind).toBe('time');
  });

  it('does not extrapolate', () => {
    const cold = { kind: 'declined', reason: 'temperature-out-of-range' };
    expect(chartTimeAt(8, 17.9)).toEqual(cold);
    expect(chartTimeAt(8, 27.1)).toEqual(cold);
    const base = { kind: 'declined', reason: 'base-out-of-range' };
    expect(chartTimeAt(3.9, 20)).toEqual(base);
    expect(chartTimeAt(25.5, 20)).toEqual(base);
  });
});

describe('typed temperatures', () => {
  it.each([
    [64, 18],
    [66, 19],
    [68, 20],
    [70, 21],
    [72, 22],
    [73, 23],
    [75, 24],
    [77, 25],
    [79, 26],
    [80, 27],
    [81, 27],
  ])('reads %i°F as %i°C', (value, celsius) => {
    expect(enteredTemperatureToCelsius({ value, unit: 'fahrenheit' })).toBe(
      celsius
    );
  });

  it('reads Fahrenheit between those, and exact outside the range', () => {
    const read = (value: number) =>
      enteredTemperatureToCelsius({ value, unit: 'fahrenheit' });
    expect(read(75.2)).toBe(24);
    expect(read(74)).toBeCloseTo(23.375, 3);
    expect(read(64.2)).toBe(18);
    expect(read(63)).toBeLessThan(18);
    expect(read(82)).toBeGreaterThan(27);
  });

  it('never gives a warmer Fahrenheit entry a longer time', () => {
    const times = Array.from({ length: 171 }, (_, i) => {
      const result = chartTimeAt(
        25,
        enteredTemperatureToCelsius({
          value: (640 + i) / 10,
          unit: 'fahrenheit',
        })
      );
      return result.kind === 'time' ? result.timeMinutes : null;
    });
    expect(times).not.toContain(null);
    expect(times).toEqual(times.toSorted((a, b) => Number(b) - Number(a)));
  });

  it('converts between units without drifting', () => {
    expect(
      convertEnteredTemperature({ value: 24, unit: 'celsius' }, 'fahrenheit')
    ).toBe(75);
    expect(
      convertEnteredTemperature({ value: 75, unit: 'fahrenheit' }, 'celsius')
    ).toBe(24);
    expect(
      convertEnteredTemperature({ value: 23.5, unit: 'celsius' }, 'fahrenheit')
    ).toBe(74.3);
  });
});

describe('getTimeAtTemperature', () => {
  it('calculates from the open 20°C recipe', () => {
    const base = make('a', 20, 8);
    expect(at([base], 24)).toEqual({
      kind: 'calculated',
      timeMinutes: 5.5,
      base,
      isUnevenRisk: false,
    });
    expect(at([base], 75, 'fahrenheit')).toMatchObject({ timeMinutes: 5.5 });
  });

  it('flags a result under 5:00, not one at 5:00', () => {
    expect(at([make('a', 20, 7)], 24)).toMatchObject({
      timeMinutes: 5,
      isUnevenRisk: false,
    });
    expect(at([make('a', 20, 6.5)], 24)).toMatchObject({
      timeMinutes: 4.5,
      isUnevenRisk: true,
    });
  });

  it('gives a published time instead of a calculated one', () => {
    const base = make('a', 20, 8);
    const warm = make('b', 24, 6);
    for (const [value, unit] of [
      [24, 'celsius'],
      [75, 'fahrenheit'],
      [75.2, 'fahrenheit'],
    ] as const) {
      expect(at([base, warm], value, unit)).toEqual({
        kind: 'published',
        view: warm,
        isCurrent: false,
      });
    }
    expect(at([base], 20)).toMatchObject({
      kind: 'published',
      isCurrent: true,
    });
    // Beyond the chart, but published.
    const hot = make('c', 29, 4);
    expect(at([base, hot], 29)).toMatchObject({ kind: 'published', view: hot });
  });

  it('matches a custom time saved at 75°F to that exact temperature', () => {
    const base = make('a', 20, 8);
    const own = make(
      'custom_1',
      23.9,
      6.25,
      { temperatureF: 75 },
      { source: 'custom' }
    );
    expect(at([base, own], 75, 'fahrenheit')).toMatchObject({ view: own });
  });

  it('uses the 20°C sibling when the open recipe is at another temperature', () => {
    const base = make('b', 20, 8);
    expect(at([make('a', 24, 6), base], 22)).toMatchObject({
      timeMinutes: 6.5,
      base,
    });
  });

  it('never borrows from another dilution or speed', () => {
    const open = make('a', 24, 6);
    const others = [
      make('b', 20, 8, { customDilution: '1+9' }),
      make('c', 20, 10, { shootingIso: 800 }),
    ];
    expect(at([open, ...others], 22)).toEqual({
      kind: 'declined',
      reason: 'no-20c-time',
    });
  });

  it('does not treat two unknown dilutions as the same', () => {
    const lost = { customDilution: null, dilutionId: 'gone' };
    expect(
      at([make('a', 24, 6, lost), make('b', 20, 8, lost)], 22)
    ).toMatchObject({ reason: 'no-20c-time' });
  });

  it('uses the open one of two conflicting 20°C times, else declines', () => {
    const a = make('a', 20, 13.5);
    const b = make('b', 20, 7.5);
    const warm = make('c', 24, 6);
    expect(at([a, b, warm], 22)).toMatchObject({ base: a });
    expect(at([b, a, warm], 22)).toMatchObject({ base: b });
    expect(at([warm, a, b], 22)).toMatchObject({
      reason: 'conflicting-20c-times',
    });
  });

  it('declines a base the chart does not reach', () => {
    for (const time of [2.5, 26, 480]) {
      expect(at([make('a', 20, time)], 22)).toMatchObject({
        reason: 'base-out-of-range',
      });
    }
  });

  it("counts a custom recipe's own time as published", () => {
    const own = make('custom_1', 20, 8, {}, { source: 'custom' });
    expect(at([own], 24)).toMatchObject({ kind: 'calculated', base: own });
  });
});

describe('what the chart applies to', () => {
  const process = { kind: 'declined', reason: 'process' };

  it.each(['color', 'slide', 'other'])('declines %s film', (colorType) => {
    expect(
      sourceFor([make('a', 20, 8)], { films: [{ ...film, colorType }] })
    ).toEqual(process);
  });

  it('declines a developer the catalogue does not know', () => {
    const homeBrew = { ...developer, slug: 'custom_dev_1', name: 'Cs41 kit' };
    const own = make(
      'custom_1',
      20,
      8,
      {},
      { source: 'custom', developer: homeBrew }
    );
    expect(sourceFor([own])).toEqual(process);
  });

  it('declines a recipe whose notes name another process', () => {
    expect(
      sourceFor([make('a', 20, 8, { notes: 'Bleach and fix as C-41.' })])
    ).toEqual(process);
  });

  it('does not borrow a 20°C time from a recipe for another process', () => {
    const open = make('a', 24, 6);
    const other = make('custom_1', 20, 8, { notes: 'C-41 kit' });
    expect(at([open, other], 22)).toMatchObject({ reason: 'no-20c-time' });
  });

  it.each([
    'Two-step C-41 kit for color negative film.',
    'CineStill Cs41 powder',
    'E-6 first developer',
    'For ECN-2 motion picture film',
    'Df96 Monobath develops and fixes at once.',
    'A mono-bath for black and white film.',
  ])('excludes a developer described as "%s"', (description) => {
    expect(isChartDeveloper({ ...developer, description })).toBe(false);
  });

  it.each(['acufine-diafine', 'moersch-mzb', 'thornton-dixactol-ultra'])(
    'excludes the two-bath developer %s',
    (slug) => {
      expect(isChartDeveloper({ ...developer, slug })).toBe(false);
    }
  );

  it.each([
    // From the catalogue: words that look like another process and are not.
    'Both parts make one working solution; it is not a two-bath process.',
    'Works well as the second bath in two-bath paper development.',
    'Colour change alone is not a reliable sign of exhaustion.',
    'Kodak Professional D-76 is a classic black and white film developer.',
  ])('keeps a developer described as "%s"', (description) => {
    expect(isChartDeveloper({ ...developer, description })).toBe(true);
  });
});
