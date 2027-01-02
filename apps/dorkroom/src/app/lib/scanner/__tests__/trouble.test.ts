import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { openOpticFilm8200i } from '../opticfilm-8200i';
import { parseRecording } from '../recording-file';
import { ReplayTransport } from '../replay-transport';
import { type ControlSetup, ScannerFault } from '../types';

const recording = parseRecording(
  new Uint8Array(
    gunzipSync(
      readFileSync(
        join(
          import.meta.dirname,
          '../../../../../public/scanner/opticfilm-8200i-600dpi.bin'
        )
      )
    )
  )
);

type Trouble =
  | 'not-home'
  | 'no-signal'
  | 'old-signal'
  | 'busy-after-stop'
  | 'feed-stuck'
  | 'no-image'
  | 'cancel-refused'
  | 'unplugged-after-image';

const STOP_MOTOR = '0208';
const SENSOR_OFF = '0122';
/** The recorded scan starts the sensor or the motor 11 times. */
const LAST_MOVE = 11;
/** What status register 0x41 keeps saying. */
const STATUS_ANSWERS = {
  'not-home': 0xd4,
  'no-signal': 0xfc,
  'old-signal': 0xfc,
  'busy-after-stop': 0xfc,
  'feed-stuck': 0xc5,
  'no-image': 0xe5,
  'cancel-refused': 0xfc,
  'unplugged-after-image': 0xfc,
} satisfies Record<Trouble, number>;

/** A recorded scanner that goes wrong at one point and from then on only
 *  listens. */
class TroubledScanner extends ReplayTransport {
  readonly sent: string[] = [];
  #trouble: Trouble;
  #moves = 0;
  #signals = 0;
  #endReads = 0;
  #wrong = false;

  constructor(trouble: Trouble) {
    super(recording);
    this.#trouble = trouble;
    this.#wrong = trouble === 'not-home';
  }

  override async controlOut(
    setup: ControlSetup,
    data: Uint8Array<ArrayBuffer>
  ) {
    const text =
      setup.value === 0x8d ? 'cancel' : Buffer.from(data).toString('hex');
    this.sent.push(text);
    if (this.#wrong) {
      if (this.#trouble === 'unplugged-after-image') {
        throw new ScannerFault('disconnected', 'Unplugged.');
      }
      if (text === 'cancel') {
        throw new ScannerFault('unexpected-answer', 'Refused.');
      }
      return;
    }
    await super.controlOut(setup, data);
    if (text === '0f01') this.#moves++;
    const last = this.#moves === LAST_MOVE;
    this.#wrong =
      (this.#trouble === 'feed-stuck' && this.#moves === 1) ||
      (this.#trouble === 'no-image' && last);
  }

  override async controlIn(setup: ControlSetup, length: number) {
    if (!this.#wrong) {
      const isEndStatus = setup.request === 12 && setup.index === 0;
      if (isEndStatus && ++this.#endReads === 2) {
        if (this.#trouble === 'busy-after-stop') {
          throw new ScannerFault('unexpected-answer', 'Busy.');
        }
      }
      return super.controlIn(setup, length);
    }
    if (this.#trouble === 'unplugged-after-image') {
      throw new ScannerFault('disconnected', 'Unplugged.');
    }
    return setup.request === 4
      ? Uint8Array.of(STATUS_ANSWERS[this.#trouble], 0x55)
      : new Uint8Array(length).fill(0x55);
  }

  override async bulkIn(length: number) {
    if (this.#trouble === 'cancel-refused' && length > 200_000) {
      this.#wrong = true;
      throw new ScannerFault('no-answer', 'Nothing came.');
    }
    return super.bulkIn(length);
  }

  imageDone() {
    this.#wrong = this.#trouble === 'unplugged-after-image';
  }

  override async waitForSignal(limitMs: number) {
    this.#signals++;
    if (this.#trouble === 'no-signal' && this.#signals === 2) {
      this.#wrong = true;
      return null;
    }
    if (this.#trouble === 'old-signal' && this.#signals === 2) return 0x20;
    return super.waitForSignal(limitMs);
  }
}

/** Takes a stop that the recording does not hold, and then stays away from
 *  home with its motor on. */
class StoppedScanner extends ReplayTransport {
  readonly sent: string[] = [];
  #stopped = false;

  override async controlOut(
    setup: ControlSetup,
    data: Uint8Array<ArrayBuffer>
  ) {
    this.sent.push(Buffer.from(data).toString('hex'));
    if (setup.value === 0x8d) this.#stopped = true;
    if (!this.#stopped) await super.controlOut(setup, data);
  }

  override async controlIn(setup: ControlSetup, length: number) {
    if (!this.#stopped) return super.controlIn(setup, length);
    return setup.request === 4
      ? Uint8Array.of(0xc5, 0x55)
      : new Uint8Array(length).fill(0x55);
  }
}

async function scanWith(trouble: Trouble) {
  const usb = new TroubledScanner(trouble);
  const result = await openOpticFilm8200i(usb)
    .scan({
      dpi: 600,
      onProgress: ({ phase, fraction }) => {
        if (phase === 'scanning' && fraction === 1) usb.imageDone();
      },
    })
    .catch((cause: Error) => cause);
  return { usb, result };
}

describe('a scanner that goes wrong', () => {
  it('is not moved when the carriage is not at home', async () => {
    const { usb, result } = await scanWith('not-home');
    expect(result).toMatchObject({ reason: 'not-home' });
    expect(usb.sent).not.toContain('0f01');
  });

  it('is stopped, and not moved on, when its signal never comes', async () => {
    const { usb, result } = await scanWith('no-signal');
    expect(result).toMatchObject({ reason: 'no-answer' });
    const after = usb.sent.slice(usb.sent.lastIndexOf('0f01') + 1);
    expect(after[0]).toBe(STOP_MOTOR);
    expect(after).toContain(SENSOR_OFF);
  });

  it('is stopped when a move does not end', async () => {
    const { usb, result } = await scanWith('feed-stuck');
    expect(result).toMatchObject({ reason: 'no-answer' });
    expect(usb.sent.slice(-3)).toEqual([
      STOP_MOTOR,
      '3d003e003f01',
      SENSOR_OFF,
    ]);
  });

  it('is sent home when the scan starts but no picture comes', async () => {
    const { usb, result } = await scanWith('no-image');
    expect(result).toMatchObject({ reason: 'no-answer' });
    const after = usb.sent.slice(usb.sent.lastIndexOf('0f01') + 1);
    expect(after).toContain(SENSOR_OFF);
  });

  it('is sent home even when it refuses to cancel', async () => {
    const { usb, result } = await scanWith('cancel-refused');
    expect(result).toMatchObject({ reason: 'no-answer' });
    const after = usb.sent.slice(usb.sent.indexOf('cancel') + 1);
    expect(after).toContain(SENSOR_OFF);
  });

  it('still gives the picture when unplugged after the last line', async () => {
    const { result } = await scanWith('unplugged-after-image');
    expect(result).toMatchObject({ width: 864, dpi: 600 });
  });

  it('ignores a signal that comes too early to be the new one', async () => {
    const { usb, result } = await scanWith('old-signal');
    expect(result).toMatchObject({ width: 864 });
    expect(usb.finished).toBe(true);
  });

  it('keeps its motor on when it only fails after being sent home', async () => {
    const { usb, result } = await scanWith('busy-after-stop');
    expect(result).toMatchObject({ width: 864 });
    expect(usb.sent.at(-1)).toBe(SENSOR_OFF);
  });

  it('keeps the scan when the infrared pass goes wrong', async () => {
    // The recording holds one pass, so the second finds no scanner.
    const scanner = openOpticFilm8200i(new ReplayTransport(recording));
    const image = await scanner.scan({ dpi: 600, cleanDust: true });
    expect(image.width).toBe(864);
    expect(image.dust?.problem).toBe('infrared-pass');
  });

  it('reports a stopped scan whose carriage never gets home', async () => {
    const stop = new AbortController();
    const usb = new StoppedScanner(recording);
    const scan = openOpticFilm8200i(usb).scan({
      dpi: 600,
      signal: stop.signal,
      onProgress: ({ phase }) => {
        if (phase === 'scanning') stop.abort();
      },
    });
    await expect(scan).rejects.toMatchObject({ reason: 'not-home' });
    expect(usb.sent.slice(-3)).toEqual([
      STOP_MOTOR,
      '3d003e003f01',
      SENSOR_OFF,
    ]);
  });
});
