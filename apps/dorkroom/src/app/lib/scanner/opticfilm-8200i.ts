/**
 * Runs the Plustek OpticFilm 8200i (USB 07b3:130d) through one scan.
 *
 * The order of steps and the numbers come from public recordings of the real
 * scanner: https://github.com/jboneng/pyopticfilm_captures and the notes in
 * https://github.com/jboneng/pyopticfilm, both GPL-3.0-or-later. Some other
 * OpticFilm 8200i units answer as 07b3:1825 and hold another chip, so this
 * driver must not open them.
 *
 * The tests replay those recordings. They prove the commands and the picture,
 * not the motor or the timing of a real scanner.
 */
/* eslint-disable react-doctor/async-await-in-loop -- a scanner takes one command at a time, in order */
import {
  darkOffsets,
  frontEndGains,
  infraredOffsets,
  lampOffsets,
  pictureGains,
  type Rgb,
  shadingMemory,
  zeroOffsets,
} from './calibration';
import { alignAndHalve, emptyPicture } from './develop-lines';
import { removeDust } from './dust-removal';
import {
  bytesToWords,
  Gl845,
  MEMORY,
  type Register,
  registers,
  STATUS,
  wordsToBytes,
} from './gl845';
import {
  FAST_RAMP,
  LONG_RAMP,
  POWER_ON,
  SET_UP,
} from './opticfilm-8200i-tables';
import {
  type FilmScanner,
  type ScanImage,
  ScannerFault,
  type ScannerModel,
  type ScannerTransport,
  type ScanPhase,
  type ScanRequest,
} from './types';

export const OPTICFILM_8200I: ScannerModel = {
  id: 'plustek-opticfilm-8200i',
  name: 'Plustek OpticFilm 8200i',
  vendorId: 0x07b3,
  productId: 0x130d,
  resolutions: [600, 900, 1200, 1800, 3600],
  infrared: true,
};

/** Sensor pixels per inch, and motor steps that give that many lines. */
const SENSOR_DPI = 7200;
const SENSOR_PIXELS = 10_368;
const SHADING_LINES = 128;

const FAST_FEED_TABLE = MEMORY + 0xc000;
const SECOND_FEED_TABLE = MEMORY + 0x1_0000;
const SHADING_TABLE = MEMORY + 0x1_4000;
const SCAN_TABLES = [MEMORY, MEMORY + 0x4000, MEMORY + 0x8000];

const LINE_PERIOD = 14_000;
/** Step times while the motor picks up speed for the scan. */
const SCAN_RAMP = [0x62a4, 0x09d5, 0x075d, 0x0638, 0x0584, 0x0506, 0x04a8];
/** Steps from the calibration spot to the first image line, ramp included. */
const FEED_TO_FILM = 0x334a;
const LONG_FEED = 0x6e82;

/** Lines the recordings ask for, sampled at twice the resolution. Staying at
 *  these keeps the carriage inside travel that a real scanner has done. */
const RECORDED_LINES = new Map([
  [600, 1210],
  [900, 1808],
  [1200, 2410],
  [1440, 2902],
  [1800, 3614],
  [3600, 7226],
]);

const POLL_MS = 15;
/** A feed by a set number of steps takes up to 3.5 s in the recordings. */
const FEED_LIMIT_MS = 8_000;
const HOME_LIMIT_MS = 60_000;
/** The scanner signals that the carriage reached its reference mark. */
const SIGNAL_REACHED = 0x20;
/** An old signal answers at once. The recordings show 3 to 5 ms. */
const OLD_SIGNAL_MS = 100;
/** The signal comes after 2.61 s in every recording. Without a stop the
 *  carriage would run about 1.7 mm further every second, to its end. */
const SIGNAL_LIMIT_MS = 3_200;
/** Anything earlier is an old signal, and stopping there would scan the wrong
 *  piece of film. */
const SIGNAL_EARLIEST_MS = 2_000;

const WHOLE_SENSOR: Register[] = [...registers('30=00 31=14')];

const MEMORY_LAYOUT: readonly (readonly Register[])[] = [
  'd0=0a',
  'd1=0a',
  'd2=0a',
  'e0=00 e1=68',
  'e2=0b e3=00',
  'e4=0b e5=01',
  'e6=15 e7=99',
  'e8=15 e9=9a',
  'ea=20 eb=32',
  'ec=20 ed=33',
  'ee=2a ef=cb',
  'f0=2a f1=cc',
  'f2=35 f3=64',
  'f4=35 f5=65',
  'f6=3f f7=fd',
  'f8=05',
].map(registers);

const bytes3 = (at: number, value: number): Register[] => [
  [at, value >> 16],
  [at + 1, (value >> 8) & 0xff],
  [at + 2, value & 0xff],
];
const bytes2 = (at: number, value: number): Register[] => [
  [at, value >> 8],
  [at + 1, value & 0xff],
];

/** Chip memory that `width` pixels need, in the chip's units of a line
 *  buffer. Slower lines (`slow` 1 and 2) need more. The divisors fit every
 *  recorded width. */
const lineBuffers = (width: number, slow: number) =>
  Math.ceil(width / ([460, 335, 280][slow] ?? 280));

/** Pixels per line that the chip passes on at full speed. A picture row
 *  takes two sensor lines, so the scan has twice the time. */
const CALIBRATION_PIXELS = 1728;
const SCAN_PIXELS = 2 * CALIBRATION_PIXELS;

/** How many extra line times a wider line needs. */
const slowdown = (width: number, pixels: number) =>
  Math.ceil(width / pixels) - 1;

/**
 * What changes with the resolution. Every rule here fits the recordings at
 * 600, 720, 900, 1200, 1440, 1800 and 3600 dpi. Below 600 dpi the maker's
 * program scans at 600 and shrinks the picture.
 */
export function scanPlan(dpi: number, lines = RECORDED_LINES.get(dpi)) {
  if (lines === undefined) {
    throw new RangeError(`No recorded scan length for ${dpi} dpi.`);
  }
  const step = SENSOR_DPI / dpi;
  // Always an even number of pixels.
  const width = 2 * Math.round(SENSOR_PIXELS / step / 2);
  // The sensor joins 4 pixels up to 1800 dpi, 2 up to 3600 and none above.
  const joined = dpi <= 1800 ? 4 : dpi <= 3600 ? 2 : 1;
  const calibrationSlow = slowdown(width, CALIBRATION_PIXELS);
  const scanSlow = slowdown(width, SCAN_PIXELS);
  const stepTime = Math.floor(
    (LINE_PERIOD * dpi * (scanSlow + 1)) / SENSOR_DPI
  );
  const fullSpeedAt = SCAN_RAMP.findIndex((time) => time <= stepTime);
  const rampSteps = Math.max(
    2,
    fullSpeedAt < 0 ? SCAN_RAMP.length + 1 : fullSpeedAt + 1
  );
  return {
    dpi,
    width,
    lines,
    joined,
    calibrationSlow,
    scanSlow,
    stepTime,
    rampSteps,
    windowStart: 198,
    windowEnd: 198 + width * step,
  } as const;
}
export type ScanPlan = ReturnType<typeof scanPlan>;

const lineLength = (width: number, joined: number) =>
  10_851 + Math.floor(width / joined);

const ramp = (stepTime: number) =>
  wordsToBytes(
    Array.from({ length: 256 }, (_, i) =>
      Math.max(stepTime, SCAN_RAMP[i] ?? stepTime)
    )
  );

/** Room for the raw lines of one pass. */
const imageBuffer = ({ lines, width }: ScanPlan) =>
  new Uint8Array(lines * width * 6);

/** One run through the scanner. */
export class ScanRun {
  readonly #chip: Gl845;
  readonly #plan: ScanPlan;
  readonly #image: Uint8Array<ArrayBuffer>;
  readonly #infrared: boolean;

  /** With `infrared` the run uses the infrared lamp, which shines through
   *  the dyes of colour film but not through dust. */
  constructor(
    usb: ScannerTransport,
    plan: ScanPlan,
    { infrared = false, buffer = imageBuffer(plan) } = {}
  ) {
    this.#infrared = infrared;
    this.#image = buffer;
    this.#chip = new Gl845(usb);
    this.#plan = plan;
  }

  /** Wakes the scanner up and makes sure the carriage is home. */
  async start(): Promise<void> {
    const chip = this.#chip;
    await chip.readEndStatus();
    await chip.write(POWER_ON);
    await chip.writeGpio();
    for (const line of ['0b=44', 'a2=0f', '0b=4c']) {
      await chip.write(registers(line));
    }
    if (!(await this.#waitForHome())) {
      throw new ScannerFault(
        'not-home',
        'The film carriage did not get back to its start position.'
      );
    }
    await this.#set('03=9f');
    await this.#set('03=8f');
    await this.#resetFrontEnd();
    await this.#blinkLamp();
    await chip.writeGpio();
    await chip.write(SET_UP);
    await this.#resetFrontEnd();
    await this.#set('03=af');
    await this.#set('03=bf');
    if (this.#infrared) {
      await this.#set('03=af');
      await this.#set('a8=24');
    }
    await chip.sleep(90);
  }

  /** Moves off the home sensor, then measures the sensor and the lamp. */
  async calibrate(): Promise<void> {
    const chip = this.#chip;
    const { width, calibrationSlow } = this.#plan;
    await this.#set('02=18 6a=46 3d=00 3e=00 3f=01');
    await this.#writeFeedTables(FAST_RAMP);
    await this.#set('0f=01');
    await this.#waitForFeed();

    const first = wordsToBytes([LINE_PERIOD, LINE_PERIOD]);
    for (const table of SCAN_TABLES) {
      await chip.writeMemory(table, first);
    }
    await this.#layOutMemory();
    await this.#set('2e=80');
    await this.#set('2f=80');

    await this.#set(
      '02=00 3d=00 3e=00 3f=01 38=36 39=b0 1c=20 10=00 11=00 12=00 13=00 14=00 15=00 2c=04 2d=b0 34=14',
      WHOLE_SENSOR,
      '32=02 33=14 04=62 01=02 05=40 1f=00 22=01 23=01 1e=10 21=01 69=01 0d=04 25=00 26=00 27=01',
      bytes3(0x35, lineLength(512, this.#plan.joined)),
      [[0x20, lineBuffers(512, 0)]]
    );
    await this.#setFrontEnd(2, [0, 0, 0]);
    await this.#setFrontEnd(5, [0x80, 0x80, 0x80]);
    await chip.sleep(100);
    await this.#set('0d=05');
    await this.#set('0d=05');
    await this.#set('0d=07');
    const low = await this.#measure(512, 1);
    await this.#setFrontEnd(5, [0xff, 0xff, 0xff]);
    await this.#clearPointers(3);
    const high = await this.#measure(512, 1);
    await this.#setFrontEnd(5, zeroOffsets(low, high));

    await this.#layOutMemory();
    await this.#set(
      '01=02 04=62 05=40 3d=00 3e=00 3f=01 22=01 23=01 2c=04 2d=b0 02=00 1f=00 1e=10 21=01 69=01 34=14',
      WHOLE_SENSOR,
      '32=28 33=9e 25=00 26=00 27=01',
      bytes3(0x35, lineLength(10_378, this.#plan.joined)),
      [[0x20, lineBuffers(10_378, 0)]]
    );
    await this.#setFrontEnd(2, [0, 0, 0]);
    await this.#clearPointers(2);
    const gains = frontEndGains(await this.#measure(10_378, 1), this.#infrared);
    await this.#setFrontEnd(2, gains);

    await chip.write([...WHOLE_SENSOR, ...registers('32=02 33=14')]);
    await this.#setFrontEnd(5, [0x80, 0x80, 0x80]);
    await this.#clearPointers(3);
    const gainedLow = await this.#measure(512, 1);
    await this.#setFrontEnd(5, [0xff, 0xff, 0xff]);
    await this.#clearPointers(3);
    const gainedHigh = await this.#measure(512, 1);
    await this.#setFrontEnd(5, zeroOffsets(gainedLow, gainedHigh));

    // Dark: the lamp is off while the sensor reads the same spot.
    await this.#set(this.#infrared ? 'a8=20' : '03=af');
    await chip.sleep(310);
    await this.#layOutMemory();
    await this.#set(
      '01=02 04=62 05=40 3d=00 3e=00 3f=01 22=01 23=01 02=00 34=14',
      this.#windowRegisters(),
      '1f=01',
      [[0x1e, 0x10 | calibrationSlow]],
      '69=01 0d=07 21=01 25=00 26=00 27=80',
      bytes3(0x35, lineLength(width, this.#plan.joined)),
      [[0x20, lineBuffers(width, 0)]]
    );
    if (!this.#infrared) {
      await this.#setFrontEnd(5, darkOffsets(gainedLow, gainedHigh));
    }
    const dark = await this.#measure(width, SHADING_LINES);
    await this.#writeShading(shadingMemory(width, dark));

    await this.#set(this.#infrared ? 'a8=24' : '03=bf');
    const lift = this.#infrared ? infraredOffsets : lampOffsets;
    await this.#setFrontEnd(5, lift(gainedLow, gainedHigh));
    await this.#layOutMemory();
    await this.#writeScanTables((LINE_PERIOD / 2) * (calibrationSlow + 1));
    await this.#set(
      '01=22 04=62 05=40 3d=00 3e=00 3f=01 22=01 23=01 34=14',
      this.#windowRegisters(),
      '02=10 1f=00',
      [[0x1e, 0x10 | calibrationSlow]],
      '69=01 0d=07 80=ff 1c=20 38=36 39=b0 10=00 11=00 12=00 13=00 14=00 15=00 21=02 24=02',
      bytes3(0x35, lineLength(width, this.#plan.joined)),
      [[0x20, lineBuffers(width, calibrationSlow)]],
      '25=00 26=00 27=80'
    );
    const white = await this.#measure(width, SHADING_LINES, true);
    await this.#writeShading(shadingMemory(width, dark, white, this.#infrared));
    if (this.#infrared) await chip.writeFrontEnd(2, gains[0]);
    else await this.#setFrontEnd(2, pictureGains(gains));
  }

  /** Carries the film from the calibration spot to the sensor. */
  async moveToFilm(): Promise<void> {
    const chip = this.#chip;
    const { rampSteps, scanSlow } = this.#plan;
    await this.#layOutMemory();
    await chip.sleep(210);
    for (let i = 0; i < 4; i++) {
      const old = await chip.waitForSignal(OLD_SIGNAL_MS);
      if (old === null || old & SIGNAL_REACHED) break;
    }
    await this.#set(
      '80=ff 01=22 04=62 05=48',
      bytes3(0x3d, LONG_FEED),
      '22=01 23=01 1c=20 38=36 39=b0 34=14',
      this.#windowRegisters(),
      [[0x1e, 0x10 | scanSlow]],
      '10=00 11=00 12=00 13=00 14=00 15=00',
      [
        [0x21, rampSteps],
        [0x24, rampSteps],
      ],
      '02=18 6a=ff'
    );
    await this.#writeFeedTables(LONG_RAMP);
    await this.#set('0f=01');
    const arrived = await this.#waitForMark();
    await this.#set('02=08');
    await this.#set('3d=00 3e=00 3f=01');
    if (!arrived) {
      throw new ScannerFault(
        'no-answer',
        'The film carriage did not report its position in time.'
      );
    }
    await this.#waitForFeed();
    await chip.sleep(380);
    await this.#set('02=18');
    await this.#set(
      // The speed-up is part of the way, in whole motor steps of two.
      bytes3(0x3d, FEED_TO_FILM - 2 * Math.ceil(rampSteps / 2)),
      '02=18 38=36 39=b0 1c=20 10=00 11=00 12=00 13=00 14=00 15=00 6a=ff'
    );
    await this.#writeFeedTables(FAST_RAMP);
    await this.#set('0f=01');
    await this.#waitForFeed();
    await chip.sleep(110);
  }

  /**
   * Scans and sends the carriage back. Returns the scanner's own bytes: lines
   * of 16-bit little-endian R, G, B, at twice the resolution down the film.
   * Null when `signal` stopped the scan.
   */
  async scan(options: {
    signal?: AbortSignal;
    onFraction?: (fraction: number) => void;
    inFlight?: number;
  }): Promise<Uint8Array<ArrayBuffer> | null> {
    const chip = this.#chip;
    const { width, lines, scanSlow, stepTime } = this.#plan;
    const raw = this.#image;
    await this.#writeScanTables(stepTime);
    await this.#set(this.#infrared ? '03=2f' : '03=3f');
    await this.#set(
      '02=30 3d=00 3e=00 3f=01 38=36 39=b0 1c=20 10=00 11=00 12=00 13=00 14=00 15=00 6a=ff 69=01 0d=07',
      bytes3(0x35, lineLength(width, this.#plan.joined)),
      [[0x20, lineBuffers(width, scanSlow)]],
      bytes3(0x25, lines * 2),
      '05=40'
    );
    let complete = false;
    let reading = false;
    let failure: unknown;
    try {
      await this.#set('01=23');
      await this.#set('0f=01');
      await this.#waitForData();
      reading = true;
      complete = await chip.readImage(raw, {
        signal: options.signal,
        inFlight: options.inFlight,
        onBytes: (received) => options.onFraction?.(received / raw.length),
      });
    } catch (cause) {
      failure = cause;
    }
    // Whatever happened, stop the sensor so that the carriage goes home.
    try {
      if (reading && !complete) await chip.cancelImage();
    } catch (cause) {
      failure ??= cause;
    }
    await this.#stopScan();
    // The picture is whole, so a problem after it must not throw it away. The
    // next scan looks at the carriage first and reports what it finds.
    if (complete) return raw;
    if (failure) throw failure;
    return null;
  }

  /** Stops the motor and the sensor after a failure, as far as the scanner
   *  still listens. */
  async halt(): Promise<void> {
    for (const line of ['02=08', '3d=00 3e=00 3f=01', '01=22']) {
      await this.#set(line).catch(() => undefined);
    }
  }

  /** Turning the sensor off is what sends the carriage home. Tries twice, and
   *  cuts the motor only when the scanner accepts neither. */
  async #sendHome(): Promise<void> {
    try {
      await this.#set('01=22');
    } catch {
      await this.#set('01=22').catch(() => this.halt());
    }
  }

  async #stopScan(): Promise<void> {
    const off = this.#infrared
      ? ['03=0f', '03=2f', '03=3f', '03=2f']
      : ['03=3f', '03=2f'];
    for (const line of off) await this.#set(line).catch(() => undefined);
    await this.#sendHome();
    // Only the lamp from here on. The motor is on its way and stays alone.
    try {
      await this.#chip.readEndStatus();
      for (const value of [0x1f, 0x0f, 0x2f, 0x3f, 0x2f, 0x3f]) {
        await this.#chip.write([[0x03, value]]);
      }
    } catch {
      // The next scan sets the lamp again.
    }
  }

  /** Waits for the carriage. False when it does not arrive in time. */
  waitForHome(): Promise<boolean> {
    return this.#waitForHome();
  }

  /** True when the scanner signals in time that the carriage has reached its
   *  reference mark. The caller has to stop the motor at once either way. */
  async #waitForMark(): Promise<boolean> {
    const started = this.#chip.now();
    for (;;) {
      const left = started + SIGNAL_LIMIT_MS - this.#chip.now();
      // Also false for a signal that this page was too busy to hear in time.
      if (left <= 0) return false;
      const signal = await this.#chip.waitForSignal(left);
      if (signal === null) return false;
      const after = this.#chip.now() - started;
      if (signal & SIGNAL_REACHED && after >= SIGNAL_EARLIEST_MS) {
        return after <= SIGNAL_LIMIT_MS;
      }
    }
  }

  async #set(...parts: (string | Register[])[]): Promise<void> {
    await this.#chip.write(
      parts.flatMap((part) => (Array.isArray(part) ? part : registers(part)))
    );
  }

  #windowRegisters(): Register[] {
    const { dpi, windowStart, windowEnd } = this.#plan;
    return [
      ...bytes2(0x30, windowStart),
      ...bytes2(0x32, windowEnd),
      ...bytes2(0x2c, dpi / 6),
    ];
  }

  async #resetFrontEnd(): Promise<void> {
    for (const [address, value] of [0xf8, 0x80, 0, 0, 0, 0, 0, 0].entries()) {
      await this.#chip.writeFrontEnd(address, value);
    }
  }

  async #setFrontEnd(first: 2 | 5, values: Rgb): Promise<void> {
    for (const [i, value] of values.entries()) {
      await this.#chip.writeFrontEnd(first + i, value);
    }
  }

  async #blinkLamp(): Promise<void> {
    for (const line of ['03=af', '03=bf', '03=af', '03=bf']) {
      await this.#set(line);
    }
  }

  async #layOutMemory(): Promise<void> {
    for (const pairs of MEMORY_LAYOUT) await this.#chip.write(pairs);
  }

  async #clearPointers(times: number): Promise<void> {
    for (let i = 0; i < times; i++) await this.#set('0d=07');
  }

  async #writeFeedTables(table: readonly number[]): Promise<void> {
    const data = wordsToBytes(table);
    await this.#chip.writeMemory(FAST_FEED_TABLE, data);
    await this.#chip.writeMemory(SECOND_FEED_TABLE, data);
  }

  async #writeScanTables(stepTime: number): Promise<void> {
    const data = ramp(stepTime);
    for (const table of SCAN_TABLES) await this.#chip.writeMemory(table, data);
  }

  async #writeShading(words: Uint16Array): Promise<void> {
    await this.#chip.writeMemory(SHADING_TABLE, wordsToBytes(words));
  }

  /** Starts the sensor, reads `lines` of `width` RGB pixels and stops it. */
  async #measure(
    width: number,
    lines: number,
    moving = false
  ): Promise<Uint16Array<ArrayBuffer>> {
    await this.#set(moving ? '01=23' : '01=03');
    await this.#set('0f=01');
    await this.#waitForData();
    const data = await this.#chip.readMemory(width * lines * 6);
    if (moving) await this.#chip.sleep(100);
    await this.#set(moving ? '01=22' : '01=02');
    await this.#waitUntil(
      async () => ((await this.#chip.read(0x40)) & 0x01) === 0,
      5_000,
      'The scanner did not stop after a measurement.'
    );
    return bytesToWords(data);
  }

  #waitForData(): Promise<void> {
    return this.#waitUntil(
      async () => ((await this.#chip.read(0x41)) & STATUS.bufferEmpty) === 0,
      20_000,
      'The scanner sent no light readings.'
    );
  }

  #waitForFeed(): Promise<void> {
    return this.#waitUntil(
      async () => {
        const status = await this.#chip.read(0x41);
        return (status & STATUS.feedDone) !== 0 && !(status & STATUS.motorOn);
      },
      FEED_LIMIT_MS,
      'The film carriage did not finish its move.'
    );
  }

  async #waitForHome(): Promise<boolean> {
    const deadline = this.#chip.now() + HOME_LIMIT_MS;
    for (;;) {
      const status = await this.#chip.read(0x41);
      if (status & STATUS.atHome && !(status & STATUS.motorOn)) return true;
      if (this.#chip.now() > deadline) return false;
      await this.#chip.sleep(100);
    }
  }

  async #waitUntil(
    done: () => Promise<boolean>,
    limitMs: number,
    problem: string
  ): Promise<void> {
    // By the clock, because a background tab stretches every sleep.
    const deadline = this.#chip.now() + limitMs;
    for (;;) {
      if (await done()) return;
      if (this.#chip.now() > deadline) {
        throw new ScannerFault('no-answer', problem);
      }
      await this.#chip.sleep(POLL_MS);
    }
  }
}

export function openOpticFilm8200i(usb: ScannerTransport): FilmScanner {
  let busy = false;
  return {
    model: OPTICFILM_8200I,
    async scan(request: ScanRequest): Promise<ScanImage> {
      if (busy) throw new Error('This scanner is already scanning.');
      busy = true;
      try {
        return await scanFrame(usb, request);
      } finally {
        busy = false;
      }
    },
    close: () => usb.close(),
  };
}

const isAbort = (cause: unknown) =>
  cause instanceof DOMException && cause.name === 'AbortError';

async function scanFrame(
  usb: ScannerTransport,
  request: ScanRequest
): Promise<ScanImage> {
  const { dpi, cleanDust, onProgress, signal } = request;
  if (!OPTICFILM_8200I.resolutions.includes(dpi)) {
    throw new RangeError(`This scanner has no ${dpi} dpi setting.`);
  }
  const plan = scanPlan(dpi);
  // All memory before the motor moves, so running out cannot cost a scan.
  let buffer: ReturnType<typeof imageBuffer> | undefined = imageBuffer(plan);
  const colour = emptyPicture(plan);
  const infrared = cleanDust ? emptyPicture(plan) : undefined;
  const report = (phase: ScanPhase, fraction: number | null = null) =>
    onProgress?.({ phase, fraction });

  const raw = await runPass(new ScanRun(usb, plan, { buffer }), signal, report);
  alignAndHalve(raw, plan, colour);
  if (!infrared) return colour;

  // The scan is good from here on, so nothing may throw it away.
  const uncleaned = (
    problem: 'infrared-pass' | 'cleaning',
    cause: unknown
  ): ScanImage => {
    const stopped = isAbort(cause) && signal?.aborted;
    if (!stopped) console.error(`Dust removal failed: ${problem}.`, cause);
    return {
      ...colour,
      dust: {
        repaired: 0,
        skipped: false,
        problem: stopped ? 'stopped' : problem,
      },
    };
  };
  report('infrared');
  try {
    const second = await runPass(
      new ScanRun(usb, plan, { buffer, infrared: true }),
      signal,
      (phase, fraction) => {
        if (phase === 'scanning') report('infrared', fraction);
      }
    );
    alignAndHalve(second, plan, infrared);
  } catch (cause) {
    return uncleaned('infrared-pass', cause);
  }
  // Dust removal needs the room.
  buffer = undefined;
  report('cleaning', 0);
  try {
    const { image, repaired, skipped, tooDusty, misaligned } = await removeDust(
      colour,
      infrared,
      { signal, onProgress: (fraction) => report('cleaning', fraction) }
    );
    if (misaligned) {
      return uncleaned('cleaning', 'the two passes could not be lined up');
    }
    return {
      ...image,
      dust: {
        repaired,
        skipped,
        ...(tooDusty && { problem: 'too-dusty' as const }),
      },
    };
  } catch (cause) {
    return uncleaned('cleaning', cause);
  }
}

/** One trip of the carriage, from home and back. Returns the raw lines. */
async function runPass(
  run: ScanRun,
  signal: AbortSignal | undefined,
  report: (phase: ScanPhase, fraction?: number | null) => void
): Promise<Uint8Array<ArrayBuffer>> {
  report('starting');
  signal?.throwIfAborted();
  await run.start();
  signal?.throwIfAborted();
  report('calibrating');
  // From here the carriage is off its home spot, and the recordings show only
  // one way back: stopping a scan. So a stop waits until the scan has begun.
  try {
    await run.calibrate();
    report('moving');
    await run.moveToFilm();
  } catch (cause) {
    await run.halt();
    throw cause;
  }
  report('scanning', 0);
  const raw = await run.scan({
    signal,
    onFraction: (fraction) => report('scanning', fraction),
  });
  report('returning');
  // A finished picture is kept either way, and the next scan checks again.
  const home = await run.waitForHome().catch(() => false);
  if (!raw && !home) {
    await run.halt();
    throw new ScannerFault(
      'not-home',
      'The scan was stopped, but the film carriage did not get home.'
    );
  }
  if (!raw) throw new DOMException('The scan was stopped.', 'AbortError');
  return raw;
}
