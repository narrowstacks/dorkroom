import type { ControlSetup, ScannerTransport } from './types';

/**
 * One step of a recorded USB session. `t` is the kind of transfer; `q`, `v`
 * and `i` are a control request's fields; `d` its data as hex. Bulk data sits
 * in a separate file, at offset `o` with `n` bytes.
 */
export type RecordedStep =
  | { t: 'in' | 'out'; q: number; v: number; i: number; d: string; n: number }
  | { t: 'bi' | 'bo'; o: number; n: number }
  /** A signal that the scanner sent by itself. */
  | { t: 'ii'; d: string; n: number };

export interface Recording {
  steps: readonly RecordedStep[];
  /** Reads recorded bulk bytes. */
  bulk: (offset: number, length: number) => Uint8Array;
}

/** A command that did not match the recording. */
export class ReplayMismatch extends Error {
  override name = 'ReplayMismatch';
}

/** A calibration value that differs from the recorded one. */
export interface CalibrationDifference {
  what: 'front-end' | 'shading';
  /** Front end address, or the word's place in the shading table. */
  at: number;
  recorded: number;
  sent: number;
}

export interface ReplayOptions {
  /** Called when the driver asks for more image than the recording holds. */
  onImageEnd?: () => void;
  onDifference?: (difference: CalibrationDifference) => void;
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const word = (bytes: Uint8Array, at: number) =>
  bytes[at] | (bytes[at + 1] << 8);

/** Bytes of `51=address 3a=high 3b=low`, the write of one front end value. */
const FRONT_END = /^51(0[2-7])3a(..)3b(..)$/;
/** The maker's program once read 4 bytes after a 3600 dpi scan, in one
 *  recording only and without a visible reason. The driver does not. */
const STRAY_READ = '0000000104000000';
const SHADING_SETUP = /^00400110/;
/** The recordings show 2607 to 2616 ms for the signal that ends a feed. */
const SIGNAL_MS = 2_610;

/**
 * Plays a recorded session back to the driver, as the scanner would.
 *
 * Every command and every table the driver sends must match the recording in
 * order and byte for byte, or the replay stops with a {@link ReplayMismatch}.
 * The one exception is calibration: gains, offsets and the shading table
 * follow from light readings through a formula of the maker's own, so values
 * that differ are reported through `onDifference` and not refused.
 *
 * Status reads are looser, because how often a program looks at the scanner
 * depends on its timing: recorded reads the driver skips are passed over, and
 * a read past the recorded ones repeats the last answer.
 */
export class ReplayTransport implements ScannerTransport {
  readonly #steps: readonly RecordedStep[];
  readonly #bulk: Recording['bulk'];
  readonly #options: ReplayOptions;
  readonly #lastAnswers = new Map<string, Uint8Array<ArrayBuffer>>();
  #at = 0;
  #clock = 0;
  #usedOfBulkIn = 0;
  #writingShading = false;
  #shadingAt = 0;
  /** Bytes of the current bulk write that the chip was told to use. */
  #bulkOutLeft = 0;

  constructor(recording: Recording, options: ReplayOptions = {}) {
    this.#steps = recording.steps;
    this.#bulk = recording.bulk;
    this.#options = options;
  }

  /** True once every recorded command was sent and every image byte read. */
  get finished(): boolean {
    return this.#steps.slice(this.#at).every((step) => step.t === 'in');
  }

  async controlIn(setup: ControlSetup, length: number) {
    this.#leaveBulkIn();
    const key = `${setup.request}/${setup.value}/${setup.index}`;
    for (let i = this.#at; i < this.#steps.length; i++) {
      const step = this.#steps[i];
      if (step.t !== 'in') break;
      if (
        step.q === setup.request &&
        step.v === setup.value &&
        step.i === setup.index
      ) {
        const answer = fromHex(step.d).slice(0, length);
        this.#lastAnswers.set(key, answer);
        this.#at = i + 1;
        return answer;
      }
    }
    const last = this.#lastAnswers.get(key);
    if (!last) {
      throw new ReplayMismatch(
        `Step ${this.#at}: read ${key}, which was not recorded up to here.`
      );
    }
    return last.slice();
  }

  async controlOut(setup: ControlSetup, data: Uint8Array<ArrayBuffer>) {
    this.#leaveBulkIn();
    const step = this.#nextCommand();
    const hex = toHex(data);
    const sent = `out ${setup.request}/${setup.value}/${setup.index} ${hex}`;
    if (
      step?.t !== 'out' ||
      step.q !== setup.request ||
      step.v !== setup.value ||
      step.i !== setup.index
    ) {
      throw this.#mismatch(sent, step);
    }
    if (step.d !== hex) {
      const mine = FRONT_END.exec(hex);
      const theirs = FRONT_END.exec(step.d);
      if (!mine || !theirs || mine[1] !== theirs[1]) {
        throw this.#mismatch(sent, step);
      }
      this.#options.onDifference?.({
        what: 'front-end',
        at: Number.parseInt(mine[1], 16),
        recorded: Number.parseInt(theirs[2] + theirs[3], 16),
        sent: Number.parseInt(mine[2] + mine[3], 16),
      });
    }
    if (setup.request === 4 && setup.value === 0x82) {
      this.#writingShading = setup.index === 1 && SHADING_SETUP.test(hex);
      this.#shadingAt = 0;
      this.#bulkOutLeft = new DataView(data.buffer).getUint32(4, true);
    }
    this.#at++;
  }

  async bulkOut(data: Uint8Array<ArrayBuffer>) {
    const step = this.#nextCommand();
    if (step?.t !== 'bo' || step.n !== data.length) {
      throw this.#mismatch(`bulk out of ${data.length} bytes`, step);
    }
    const recorded = this.#bulk(step.o, step.n);
    // The first motor table of a scan declares 4 bytes but sends a full packet,
    // and the rest of a last packet is whatever the sender had in memory.
    const used = Math.min(data.length, this.#bulkOutLeft);
    this.#bulkOutLeft -= used;
    for (let i = 0; i < used; i += 2) {
      if (data[i] === recorded[i] && data[i + 1] === recorded[i + 1]) continue;
      if (!this.#writingShading) {
        throw this.#mismatch(`bulk out that differs at byte ${i}`, step);
      }
      const at = (this.#shadingAt + i) / 2;
      // The chip does not use the last 4 words of each 256.
      if (at % 256 >= 252) continue;
      this.#options.onDifference?.({
        what: 'shading',
        at,
        recorded: word(recorded, i),
        sent: word(data, i),
      });
    }
    this.#shadingAt += data.length;
    this.#at++;
  }

  async bulkIn(length: number) {
    const parts: Uint8Array[] = [];
    let missing = length;
    while (missing > 0) {
      const step = this.#steps[this.#at];
      if (step?.t === 'in' && parts.length === 0) {
        this.#at++;
        continue;
      }
      if (step?.t !== 'bi') break;
      const size = Math.min(missing, step.n - this.#usedOfBulkIn);
      parts.push(this.#bulk(step.o + this.#usedOfBulkIn, size));
      missing -= size;
      this.#usedOfBulkIn += size;
      if (this.#usedOfBulkIn === step.n) {
        this.#usedOfBulkIn = 0;
        this.#at++;
      }
    }
    if (missing > 0) this.#options.onImageEnd?.();
    const data = new Uint8Array(length - missing);
    let at = 0;
    for (const part of parts) {
      data.set(part, at);
      at += part.length;
    }
    return data;
  }

  async waitForSignal(_limitMs: number): Promise<number | null> {
    this.#leaveBulkIn();
    const step = this.#nextCommand();
    if (step?.t !== 'ii') throw this.#mismatch('a wait for a signal', step);
    this.#at++;
    this.#clock += SIGNAL_MS;
    return fromHex(step.d)[0];
  }

  /** Takes no time, but moves the recording's clock. */
  async sleep(ms: number): Promise<void> {
    this.#clock += ms;
  }

  now(): number {
    return this.#clock;
  }

  async close() {
    // Nothing is open.
  }

  /** Skips recorded status reads and returns the next recorded command. */
  #nextCommand(): RecordedStep | undefined {
    while (this.#steps[this.#at]?.t === 'in') this.#at++;
    const step = this.#steps[this.#at];
    if (step?.t === 'out' && step.d === STRAY_READ) {
      this.#at++;
      while (this.#steps[this.#at]?.t !== 'bi') this.#at++;
      this.#at++;
      return this.#nextCommand();
    }
    return step;
  }

  #leaveBulkIn() {
    if (this.#usedOfBulkIn > 0) {
      throw new ReplayMismatch(
        `Step ${this.#at}: left recorded data after ${this.#usedOfBulkIn} bytes.`
      );
    }
  }

  #mismatch(sent: string, step: RecordedStep | undefined) {
    const expected = step
      ? 'q' in step
        ? `${step.t} ${step.q}/${step.v}/${step.i} ${step.d}`
        : `${step.t} of ${step.n} bytes`
      : 'the end of the recording';
    return new ReplayMismatch(
      `Step ${this.#at}: driver sent ${sent}; recording has ${expected}.`
    );
  }
}
