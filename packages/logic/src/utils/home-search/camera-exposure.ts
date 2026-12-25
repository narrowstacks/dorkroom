/**
 * Camera-exposure answers: the same exposure with one value changed or some
 * stops added, the EV of a setting, settings for an EV, Sunny 16, and the
 * stops between two apertures or speeds. Other camera talk gets a link to the
 * Camera Exposure calculator, filled in with what was typed.
 *
 * EV here is always the calculator's: scene brightness at ISO 100.
 */

import {
  DEFAULT_CAMERA_EXPOSURE_APERTURE,
  DEFAULT_CAMERA_EXPOSURE_ISO,
  STANDARD_APERTURES,
  STANDARD_SHUTTER_SPEEDS,
} from '../../constants/camera-exposure-defaults';
import { cameraExposureLink } from '../../schemas/camera-exposure-calculator.schema';
import type {
  CameraExposureFormState,
  SolveFor,
} from '../../types/camera-exposure-calculator';
import {
  calculateEV,
  calculateExposureValue,
  findNearestStandard,
  formatAperture,
  formatShutterSpeed,
  getEquivalentExposures,
  getEVDescription,
  solveForAperture,
  solveForShutterSpeed,
} from '../camera-exposure-calculations';
import { fact, formatTypedSeconds, trimNumber } from './format';
import { findStopChange } from './printing';
import { findDims, findTime, type Span } from './query';
import type { HomeAnswer, HomeAnswerFact, HomeReading } from './types';

type CameraExposureAnswer = Extract<HomeAnswer, { kind: 'camera_exposure' }>;
type Settings = Partial<
  Pick<CameraExposureFormState, 'aperture' | 'shutterSpeed' | 'iso'>
>;
type Setting = keyof Settings;
type Pair = Settings & { aperture: number; shutterSpeed: number };

/* ------------------------------------------------------------------ *
   Reading
 * ------------------------------------------------------------------ */

/**
 * Anything plausibly about exposing in camera: an f-number, EV, sunny 16,
 * aperture or shutter talk.
 */
const CAMERA_EXPOSURE =
  /\bf\s*\/\s*\d|\bf\d+(?:\.\d+)?\b|\bev\b|\bsunny\s*16\b|\bapertures?\b|\bshutter\b|\bequivalent exposures?\b|\bexposure value\b|\bcamera exposure\b|\blight meter\b/;

/** A shutter fraction ("1/125"); only read so when no print size is in the query. */
const SHUTTER_FRACTION =
  /(?:^|\s)1\/(?:\d{3,4}|15|30|60)(?:\s*s(?:ec)?)?(?:\s|$)/;

/*
 * Each value pattern captures what comes before the value, then its number. No
 * lookbehind: the legacy build is ES5, which cannot parse one.
 */

/** An EV given as a number: "ev 15", "ev-2". */
const EV = /(^|\W)ev\s*(-?\d+(?:\.\d+)?)(?![\w/]|\.\d)/g;

/** The query gives an EV, so a time in it is a shutter speed. */
export const namesEv = (text: string): boolean => text.search(EV) !== -1;

const APERTURE =
  /(^|[^\w./])f(?:\s*\/\s*)?(\d+,\d(?![\d/])|\d+(?:\.\d+)?)(?![\w/]|\.\d)/g;
const ISO = /(^|\W)(?:iso|asa|ei)\s*(\d+)(?![\w/]|\.\d)/g;
const shutterPattern = (denominator: string) =>
  new RegExp(
    String.raw`(^|[^\w./])1\s*\/\s*(${denominator})(?:th|\s*(?:seconds?|secs?|s))?(?![\w/]|\.\d)`,
    'g'
  );
/** 1/15 and faster is always a shutter speed, never part of a stop. */
const FAST_SHUTTER = shutterPattern(String.raw`1[5-9]|[2-9]\d|\d{3,}`);
const SLOW_SHUTTER = shutterPattern(String.raw`\d+(?:\.\d+)?`);

const SEPARATOR = /\b(?:to|vs|versus)\b|->|→| - /g;

/** Words that change nothing about how a question reads. */
const FILLER = new Set(
  (
    'a and are at camera equivalent exposure ev film for how in is many of on ' +
    'rule same setting settings shutter speed stop stops the what whats ' +
    'which with aperture'
  ).split(' ')
);

/** What each value can plausibly be; outside this it is a typo ("f/0"). */
const LIMITS = {
  aperture: [0.5, 512],
  shutterSpeed: [1 / 64000, 24 * 3600],
  iso: [1, 1_000_000],
} as const satisfies Record<Setting, readonly [number, number]>;

interface CameraReading {
  /** The settings typed, the first of any given twice. */
  from: Settings;
  /** The one value after "to", when the question changes one. */
  to: { kind: Setting; value: number } | null;
  ev: number | null;
  sunny16: boolean;
  /** A change in stops; positive is more light, as on the Stops calculator. */
  stops: number | null;
  /** Every word was understood. */
  complete: boolean;
  /** A value no camera has ("f/0", "1/0", "iso 0"). */
  impossible: boolean;
}

function readCamera(query: string): CameraReading {
  // "+1 ev" is exposure compensation: a change of one stop.
  let rest = query.replace(/([+-][\d./]+)\s*ev\b(?!\s*-?\d)/g, '$1 stop');
  // Bars, not spaces, so the words either side never read as one value.
  const spend = ({ index, length }: Span) => {
    rest =
      rest.slice(0, index) + '|'.repeat(length) + rest.slice(index + length);
  };
  const take = (pattern: RegExp) =>
    [...rest.matchAll(pattern)].map((match) => {
      const [whole, before, number] = match;
      const at = match.index + before.length;
      spend({ index: at, length: whole.length - before.length });
      return { value: Number(number?.replace(',', '.')), at };
    });
  const seconds = (found: ReturnType<typeof take>) =>
    found.map(({ value, at }) => ({ value: 1 / value, at }));

  const evs = take(EV);
  const sunny16 = take(/(^|\W)sunny\s*16\b/g).length > 0;
  const iso = take(ISO);
  const aperture = take(APERTURE);
  const shutterSpeed = seconds(take(FAST_SHUTTER));
  const change = findStopChange(rest);
  // "1/8 - 1/2" is two speeds; "1/8 -1/2" and "1/8 - 1/2 stop" are a change.
  const isChange =
    change !== null &&
    !/^\W*[+-]\s+[\d./]+$/.test(
      rest.slice(change.index, change.index + change.length)
    );
  if (isChange) spend(change);
  shutterSpeed.push(...seconds(take(SLOW_SHUTTER)));
  for (let time = findTime(rest); time; time = findTime(rest)) {
    shutterSpeed.push({ value: time.seconds, at: time.index });
    spend(time);
  }
  shutterSpeed.sort((a, b) => a.at - b.at);

  const from: Settings = {};
  const separators = [...rest.matchAll(SEPARATOR)];
  const split = separators[0]?.index ?? Number.POSITIVE_INFINITY;
  const after: { kind: Setting; value: number }[] = [];
  let twice: CameraReading['to'] = null;
  let clear = separators.length <= 1 && evs.length <= 1;
  let impossible = false;
  for (const [kind, found] of [
    ['aperture', aperture],
    ['shutterSpeed', shutterSpeed],
    ['iso', iso],
  ] as const) {
    // In "to f/2.8 from f/8" the first is the target, so neither is filled in.
    if (found[0] && !(found[1] && found[0].at > split)) {
      from[kind] = found[0].value;
    }
    const [low, high] = LIMITS[kind];
    impossible ||= found.some(({ value }) => !(value >= low && value <= high));
    for (const { value, at } of found) {
      if (at > split) after.push({ kind, value });
    }
    if (found.length > 1) {
      // Only one value may change, and only across a "to".
      clear &&=
        twice === null &&
        found.length === 2 &&
        found[0].at < split &&
        found[1].at > split;
      twice = { kind, value: found[1].value };
    }
  }
  // "f/8 1/125 to iso 400" changes the film from the default speed.
  const isoAlone = !twice && after.length === 1 && after[0].kind === 'iso';
  if (isoAlone) delete from.iso;
  const unread = rest
    .replace(SEPARATOR, ' ')
    .split(/[^a-z0-9.+\-/%]+/)
    .filter((word) => word !== '' && !FILLER.has(word));
  return {
    from,
    to: twice ?? (isoAlone ? after[0] : null),
    ev: evs[0]?.value ?? null,
    sunny16,
    stops: isChange ? change.stops : null,
    complete:
      clear &&
      unread.length === 0 &&
      (twice !== null || isoAlone || !after.length),
    impossible,
  };
}

/* ------------------------------------------------------------------ *
   Writing
 * ------------------------------------------------------------------ */

/** "1/125", "2s". Between marks near a second, "0.7s" beats "1/1". */
const shutterText = (seconds: number): string =>
  seconds < 0.4 || seconds === 0.5
    ? formatShutterSpeed(seconds)
    : formatTypedSeconds(seconds);

const FORMAT = {
  aperture: formatAperture,
  shutterSpeed: shutterText,
  iso: (iso: number) => `ISO ${iso}`,
} as const satisfies Record<Setting, (value: number) => string>;

const pairText = (pair: Pair) =>
  `${formatAperture(pair.aperture)} at ${shutterText(pair.shutterSpeed)}`;

const evText = (ev: number) =>
  `EV ${ev < 0 ? '−' : ''}${trimNumber(Math.abs(ev), 1)}`;

/** "1 stop", "1 2⁄3 stops"; a change on no third stays a decimal. */
function stopsText(stops: number): string {
  const size = Math.abs(stops);
  const thirds = Math.round(size * 3);
  const whole = Math.floor(thirds / 3);
  const part = thirds % 3 ? `${thirds % 3}⁄3` : '';
  const number =
    Math.abs(size * 3 - thirds) > 1e-6
      ? trimNumber(size)
      : [whole || !part ? whole : '', part].filter(String).join(' ');
  return `${number} ${size > 0 && size <= 1 ? 'stop' : 'stops'}`;
}

const moreOrLess = (stops: number) => (stops > 0 ? 'more' : 'less');

/**
 * Stops of light gained, to the nearest third: marked values are rounded
 * (f/11 is 11.3, 1/60 is 1/64), so whole-stop steps come out at 0.92 or 1.08.
 */
function lightGained(kind: Setting, from: number, to: number): number {
  const logs = Math.log2(to / from);
  return Math.round((kind === 'aperture' ? -2 * logs : logs) * 3) / 3;
}

const read = (text: string, assumed = false): HomeReading => ({
  text: assumed ? `${text} (default)` : text,
  assumed,
});

const readPair = ({ aperture, shutterSpeed }: Pair) => [
  read(formatAperture(aperture)),
  read(shutterText(shutterSpeed)),
];

const readIso = (typed: number | undefined) =>
  read(FORMAT.iso(typed ?? DEFAULT_CAMERA_EXPOSURE_ISO), typed === undefined);

const cameraAnswer = ({
  link,
  ...answer
}: Pick<CameraExposureAnswer, 'title' | 'readAs' | 'figure'> &
  Partial<Pick<CameraExposureAnswer, 'facts' | 'notes' | 'footnote'>> & {
    link: Settings & { solveFor?: SolveFor };
  }): CameraExposureAnswer => ({
  kind: 'camera_exposure',
  badge: 'Camera',
  facts: [],
  notes: [],
  footnote: null,
  ...answer,
  link: {
    label: 'Open Camera Exposure',
    target: { to: '/exposure', search: cameraExposureLink.build(link) },
  },
});

/* ------------------------------------------------------------------ *
   Answers
 * ------------------------------------------------------------------ */

const MARKS = {
  aperture: STANDARD_APERTURES,
  shutterSpeed: STANDARD_SHUTTER_SPEEDS,
};

interface Solved {
  kind: 'aperture' | 'shutterSpeed';
  value: number;
  mark: number;
}

/**
 * A solved value as it is shown: the calculator's mark when that is within
 * ordinary rounding (`slack`, in stops), else the exact value. Times of a
 * second or more can be counted, so they keep closer to exact. Null when the
 * value is past the marked scale.
 */
function solved(
  kind: Solved['kind'],
  exact: number,
  slack = 0.2
): Solved | null {
  const mark = findNearestStandard(exact, MARKS[kind]).value;
  const off = (kind === 'aperture' ? 2 : 1) * Math.abs(Math.log2(exact / mark));
  const marks = MARKS[kind].map((m) => m.value);
  const inside = exact >= Math.min(...marks) && exact <= Math.max(...marks);
  // Written so that a NaN or infinite value is off the scale too.
  if (!inside && !(off <= 1 / 3)) return null;
  const limit =
    kind === 'shutterSpeed' && exact >= 1 ? Math.min(slack, 0.1) : slack;
  return { kind, value: off <= limit ? mark : exact, mark };
}

/** The shutter for an aperture at an EV, or the aperture for a shutter. */
const solveAt = (
  ev: number,
  iso: number,
  given: { aperture: number } | { shutterSpeed: number }
) =>
  'aperture' in given
    ? solved('shutterSpeed', solveForShutterSpeed(ev, given.aperture, iso))
    : solved('aperture', solveForAperture(ev, given.shutterSpeed, iso));

/** The mark nearest an exact value, where a dial has no such setting. */
const markFacts = ({ kind, value, mark }: Solved): HomeAnswerFact[] =>
  value === mark || (kind === 'shutterSpeed' && value >= 1)
    ? []
    : [fact('Nearest mark', FORMAT[kind](mark))];

/** The marked pairs nearest an aperture that give the same exposure. */
function nearbyPairs(ev: number, iso: number, aperture: number, most: number) {
  const distance = (value: number) => Math.abs(Math.log2(value / aperture));
  return getEquivalentExposures(ev, iso, aperture, 1)
    .filter((row) => distance(row.aperture) > 0.1)
    .toSorted((a, b) => distance(a.aperture) - distance(b.aperture))
    .slice(0, most)
    .toSorted((a, b) => a.aperture - b.aperture)
    .map((row) =>
      fact(`At ${row.apertureLabel}`, shutterText(row.shutterSpeed))
    );
}

const ROUNDED = 'Rounded to the nearest marked settings.';

/** "f/8 1/125 to f/2.8": the same exposure with one value changed. */
function equivalentAnswer(
  from: Pair,
  to: { kind: Setting; value: number }
): CameraExposureAnswer | null {
  const isoChanges = to.kind === 'iso';
  const baseIso = from.iso ?? DEFAULT_CAMERA_EXPOSURE_ISO;
  const result = solveAt(
    calculateEV(from.aperture, from.shutterSpeed, baseIso),
    isoChanges ? to.value : baseIso,
    to.kind === 'shutterSpeed'
      ? { shutterSpeed: to.value }
      : { aperture: to.kind === 'aperture' ? to.value : from.aperture }
  );
  if (!result) return null;
  const target = FORMAT[to.kind](to.value);
  const change = (kind: 'aperture' | 'shutterSpeed', value: number) => {
    const stops = lightGained(kind, from[kind], value);
    return fact(
      kind === 'aperture' ? 'Aperture' : 'Shutter',
      FORMAT[kind](value),
      stops ? `${stopsText(stops)} ${moreOrLess(stops)} light` : null
    );
  };
  const showIso = isoChanges || from.iso !== undefined;
  return cameraAnswer({
    title: `${pairText(from)}${showIso ? `, ISO ${baseIso}` : ''} to ${target}`,
    readAs: [
      ...readPair(from),
      ...(showIso ? [readIso(from.iso)] : []),
      read(`to ${target}`),
    ],
    figure: {
      value: FORMAT[result.kind](result.value),
      unit: null,
      caption: `at ${isoChanges ? `${formatAperture(from.aperture)} and ` : ''}${target} is the same exposure`,
    },
    facts: [
      ...(to.kind === 'aperture' || to.kind === 'shutterSpeed'
        ? [change(to.kind, to.value)]
        : []),
      change(result.kind, result.value),
      ...markFacts(result),
    ],
    footnote: result.value === result.mark ? ROUNDED : null,
    link: {
      ...from,
      iso: showIso ? baseIso : undefined,
      solveFor: result.kind,
    },
  });
}

/** "f/11 to f/16": the stops between two apertures or two speeds. */
function differenceAnswer(
  kind: 'aperture' | 'shutterSpeed',
  from: number,
  to: number,
  link: Settings
): CameraExposureAnswer {
  const stops = lightGained(kind, from, to);
  const [first, second] = [FORMAT[kind](from), FORMAT[kind](to)];
  const text = stopsText(stops);
  const at = text.lastIndexOf(' ');
  const keep =
    kind === 'aperture'
      ? `${text} ${stops > 0 ? 'faster' : 'slower'} shutter`
      : `${stops > 0 ? 'close' : 'open'} the aperture ${text}`;
  return cameraAnswer({
    title: `${first} to ${second}`,
    readAs: [read(first), read(`to ${second}`)],
    figure: {
      value: text.slice(0, at),
      unit: text.slice(at + 1),
      caption: stops
        ? `${moreOrLess(stops)} light with ${second}`
        : 'apart: the same light',
    },
    facts: stops
      ? [
          fact('Light', `×${Number((2 ** stops).toPrecision(2))}`),
          fact('To keep the exposure', keep),
        ]
      : [],
    footnote: 'To the nearest third of a stop.',
    link,
  });
}

/** "1/60 f5.6 +2 stops": more (+) or less (-) light, on the shutter. */
function changeAnswer(from: Pair, stops: number): CameraExposureAnswer | null {
  // Never so rounded that the change disappears.
  const slack = Math.min(0.2, Math.abs(stops) / 2);
  const result = solved('shutterSpeed', from.shutterSpeed * 2 ** stops, slack);
  if (!result) return null;
  const aperture = solved('aperture', from.aperture / 2 ** (stops / 2), slack);
  const amount = `${stopsText(stops)} ${moreOrLess(stops)} light`;
  return cameraAnswer({
    title: `${pairText(from)}, ${amount}`,
    readAs: [
      ...readPair(from),
      ...(from.iso === undefined ? [] : [readIso(from.iso)]),
      read(amount),
    ],
    figure: {
      value: shutterText(result.value),
      unit: null,
      caption: `at ${formatAperture(from.aperture)} gives ${amount}`,
    },
    facts: [
      ...markFacts(result),
      ...(aperture
        ? [
            fact(
              'Or change the aperture',
              formatAperture(aperture.value),
              `at ${shutterText(from.shutterSpeed)}`
            ),
          ]
        : []),
    ],
    footnote: result.value === result.mark ? ROUNDED : null,
    link: { ...from, solveFor: 'shutterSpeed' },
  });
}

/** "f/8 1/125 iso 400": the scene brightness that setting is right for. */
function evAnswer(from: Pair): CameraExposureAnswer {
  const iso = from.iso ?? DEFAULT_CAMERA_EXPOSURE_ISO;
  const { ev, description } = calculateExposureValue(
    from.aperture,
    from.shutterSpeed,
    iso
  );
  // A meter set to the film's speed reads the EV of the aperture and shutter
  // alone, which differs from the EV at ISO 100 the calculator shows.
  const metered = calculateEV(from.aperture, from.shutterSpeed, 100);
  return cameraAnswer({
    title: `${pairText(from)}, ISO ${iso}`,
    readAs: [...readPair(from), readIso(from.iso)],
    figure: {
      value: evText(ev),
      unit: null,
      caption: 'scene brightness, given at ISO 100',
    },
    facts: [
      ...(description ? [fact('Scene', description)] : []),
      ...(iso === 100
        ? []
        : [
            fact(
              `EV at ISO ${iso}`,
              evText(metered),
              `on a meter set to ISO ${iso}`
            ),
          ]),
      ...nearbyPairs(ev, iso, from.aperture, 2),
    ],
    footnote: ROUNDED,
    link: { ...from, iso, solveFor: 'shutterSpeed' },
  });
}

/** "ev 15", "ev 12 iso 400 f/4": a setting for a scene's brightness. */
function settingForEv(
  ev: number,
  typed: Settings
): CameraExposureAnswer | null {
  const iso = typed.iso ?? DEFAULT_CAMERA_EXPOSURE_ISO;
  let { aperture, shutterSpeed } = typed;
  let result: Solved | null = null;
  if (aperture === undefined && shutterSpeed === undefined) {
    // The calculator's default aperture, or the nearest one that a marked
    // shutter speed reaches.
    const row = getEquivalentExposures(ev, iso, 1, 1).toSorted(
      (a, b) =>
        Math.abs(Math.log2(a.aperture / DEFAULT_CAMERA_EXPOSURE_APERTURE)) -
        Math.abs(Math.log2(b.aperture / DEFAULT_CAMERA_EXPOSURE_APERTURE))
    )[0];
    ({ aperture, shutterSpeed } = row ?? {});
  } else if (aperture !== undefined) {
    result = solveAt(ev, iso, { aperture });
    shutterSpeed = result?.value;
  } else if (shutterSpeed !== undefined) {
    result = solveAt(ev, iso, { shutterSpeed });
    aperture = result?.value;
  }
  if (aperture === undefined || shutterSpeed === undefined) return null;
  const pair: Pair = { aperture, shutterSpeed };
  const given = readPair(pair)[result?.kind === 'aperture' ? 1 : 0];
  const description = getEVDescription(ev);
  const notes = description ? [`${description}.`] : [];
  if (iso !== 100) {
    notes.push(
      `${evText(ev)} is the scene at ISO 100. A meter set to ISO ${iso} reads it as ${evText(ev + Math.log2(iso / 100))}.`
    );
  }
  return cameraAnswer({
    title: `Settings for ${evText(ev)}, ISO ${iso}`,
    readAs: [
      read(`${evText(ev)} scene (as at ISO 100)`),
      readIso(typed.iso),
      ...(result ? [given] : []),
    ],
    figure: {
      value: result ? FORMAT[result.kind](result.value) : pairText(pair),
      unit: null,
      caption: `at ${result ? `${given.text}, ` : ''}ISO ${iso}`,
    },
    facts: [
      ...(result ? markFacts(result) : []),
      ...nearbyPairs(ev, iso, aperture, 4),
    ].slice(0, 4),
    notes,
    footnote: ROUNDED,
    link: { ...pair, iso, solveFor: result?.kind ?? 'shutterSpeed' },
  });
}

/** "sunny 16 iso 400": f/16 at the marked speed nearest 1/ISO. */
function sunny16Answer(
  typedIso: number | undefined
): CameraExposureAnswer | null {
  const iso = typedIso ?? DEFAULT_CAMERA_EXPOSURE_ISO;
  const shutterSpeed = solved('shutterSpeed', 1 / iso)?.mark;
  if (shutterSpeed === undefined) return null;
  const rule = shutterText(1 / iso);
  const shown = shutterText(shutterSpeed);
  return cameraAnswer({
    title: `Sunny 16 at ISO ${iso}`,
    readAs: [read('sunny 16'), readIso(typedIso)],
    figure: {
      value: shown,
      unit: null,
      caption: `at f/16 in bright sun${shown === rule ? '' : `, nearest mark to ${rule}`}`,
    },
    facts: nearbyPairs(calculateEV(16, 1 / iso, iso), iso, 16, 4),
    notes: ['In bright sun, set f/16 and a shutter speed of 1 over the ISO.'],
    footnote: ROUNDED,
    link: { aperture: 16, shutterSpeed, iso, solveFor: 'shutterSpeed' },
  });
}

/** The figure a fully read question has, or null when it asks for none. */
function solvedAnswer(reading: CameraReading): CameraExposureAnswer | null {
  const { from, to, ev, sunny16, stops } = reading;
  const { aperture, shutterSpeed, iso } = from;
  const pair: Pair | null =
    aperture !== undefined && shutterSpeed !== undefined
      ? { ...from, aperture, shutterSpeed }
      : null;
  const none = aperture === undefined && shutterSpeed === undefined;
  if (
    [ev !== null, sunny16, to !== null, stops !== null].filter(Boolean).length >
    1
  ) {
    return null;
  }
  if (sunny16) return none ? sunny16Answer(iso) : null;
  if (ev !== null) return pair ? null : settingForEv(ev, from);
  if (stops !== null) return pair && stops ? changeAnswer(pair, stops) : null;
  if (!to) return pair && evAnswer(pair);
  if (pair) return equivalentAnswer(pair, to);
  const first = from[to.kind];
  return to.kind === 'iso' || first === undefined
    ? null
    : differenceAnswer(to.kind, first, to.value, from);
}

/** "f 8" is an f-number only next to a shutter fraction: "f 8 1/125". */
const joinFNumbers = (text: string) =>
  text
    .replace(/\bf (?=\d+(?:\.\d+)?,? (?:at |and )?1\/\d{2,4}(?![\d/]))/g, 'f/')
    .replace(
      /(^|[^\w/.])(1\/\d{2,4}s?,? (?:at |and |to )?)f (?=\d)/g,
      '$1$2f/'
    );

/**
 * The answer to a camera exposure question, or null when the query is not
 * one. A query it cannot read in full, or whose answer is past the marked
 * scale, gets the link alone, filled in with the settings that were typed.
 *
 * @example
 * ```typescript
 * cameraExposureAnswer('f/8 1/125 to f/2.8')?.figure?.value; // '1/1000'
 * ```
 */
export function cameraExposureAnswer(
  query: string
): CameraExposureAnswer | null {
  const hasSizes = findDims(query).length > 0;
  const isCamera =
    CAMERA_EXPOSURE.test(query) || (!hasSizes && SHUTTER_FRACTION.test(query));
  const text = joinFNumbers(query);
  // "ev15" and "f 8 1/50" count only when read in full and answered.
  if (!isCamera && text === query && !/\bev-?\d/.test(query)) return null;
  const reading = readCamera(text);
  const { complete, impossible, from } = reading;
  const answer = complete && !impossible ? solvedAnswer(reading) : null;
  if (answer || !isCamera) return answer;
  return cameraAnswer({
    title: 'Camera Exposure calculator',
    readAs: [],
    figure: null,
    notes: [
      'Balance aperture, shutter speed and ISO, find equivalent exposures, and compare settings in EV.',
    ],
    // With a print size, a fraction may be a border.
    link: hasSizes || impossible ? {} : from,
  });
}
