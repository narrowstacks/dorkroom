/**
 * Talks to a Genesys GL845 scanner chip over USB: registers, memory and the
 * analog front end. Knows nothing about one scanner model.
 *
 * The request codes come from public recordings
 * (https://github.com/jboneng/pyopticfilm_captures, GPL-3.0-or-later) and
 * match the `genesys` backend of SANE (GPL-2.0-or-later).
 */
/* eslint-disable react-doctor/async-await-in-loop -- a scanner takes one command at a time, in order */
import {
  type ControlSetup,
  ScannerFault,
  type ScannerTransport,
} from './types';

export type Register = readonly [address: number, value: number];
type Bytes = Uint8Array<ArrayBuffer>;

const REQUEST_REGISTER = 0x04;
const REQUEST_BUFFER = 0x0c;
const VALUE_SETUP_BULK = 0x82;
const VALUE_SET_REGISTERS = 0x83;
const VALUE_GPIO = 0x8c;
const VALUE_CANCEL = 0x8d;
const VALUE_READ = 0x8e;
/** The chip answers this byte when it accepted a request. */
const ACCEPTED = 0x55;
/** One control transfer holds this many registers. */
const REGISTERS_PER_WRITE = 32;
const USB_PACKET = 512;
/** Bytes per image read: whole packets, and about a tenth of a second. */
const IMAGE_READ = 256 * 1024;

export const MEMORY = 0x1000_0000;

/** Status register 0x41. */
export const STATUS = {
  motorOn: 0x01,
  atHome: 0x08,
  feedDone: 0x20,
  bufferEmpty: 0x40,
} as const;

/** Reads `01=22 02=38` into register pairs. */
export function registers(text: string): readonly Register[] {
  return text
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [address, value] = pair.split('=');
      return [Number.parseInt(address, 16), Number.parseInt(value, 16)];
    });
}

/** Little-endian 16-bit words as bytes, whatever the computer's own order. */
export function wordsToBytes(words: ArrayLike<number>): Bytes {
  const bytes = new Uint8Array(words.length * 2);
  for (let i = 0; i < words.length; i++) {
    bytes[2 * i] = words[i] & 0xff;
    bytes[2 * i + 1] = words[i] >> 8;
  }
  return bytes;
}

export function bytesToWords(bytes: Uint8Array): Uint16Array<ArrayBuffer> {
  const words = new Uint16Array(bytes.length >> 1);
  for (let i = 0; i < words.length; i++) {
    words[i] = bytes[2 * i] | (bytes[2 * i + 1] << 8);
  }
  return words;
}

function addressAndLength(address: number, length: number): Bytes {
  const bytes = new Uint8Array(8);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, address, true);
  view.setUint32(4, length, true);
  return bytes;
}

export class Gl845 {
  readonly #usb: ScannerTransport;

  constructor(usb: ScannerTransport) {
    this.#usb = usb;
  }

  /** Writes registers in order, as many per transfer as fit. */
  async write(pairs: readonly Register[]): Promise<void> {
    for (let i = 0; i < pairs.length; i += REGISTERS_PER_WRITE) {
      const data = Uint8Array.from(
        pairs.slice(i, i + REGISTERS_PER_WRITE).flat()
      );
      await this.#out(
        { request: REQUEST_REGISTER, value: VALUE_SET_REGISTERS, index: 0 },
        data
      );
    }
  }

  async read(address: number): Promise<number> {
    const answer = await this.#in(
      {
        request: REQUEST_REGISTER,
        value: address > 0xff ? VALUE_READ | 0x100 : VALUE_READ,
        index: ((address & 0xff) << 8) | 0x22,
      },
      2
    );
    if (answer[1] !== ACCEPTED) {
      throw new ScannerFault(
        'unexpected-answer',
        `Register 0x${address.toString(16)} answered without its check byte.`
      );
    }
    return answer[0];
  }

  /** Writes one 16-bit register of the analog front end. */
  async writeFrontEnd(address: number, value: number): Promise<void> {
    await this.write([
      [0x51, address],
      [0x3a, value >> 8],
      [0x3b, value & 0xff],
    ]);
  }

  /** Writes scanner memory. Data goes out in whole USB packets, so a last
   *  part packet is filled with zeros; `length` tells the chip what counts. */
  async writeMemory(
    address: number,
    data: Bytes,
    length = data.length
  ): Promise<void> {
    await this.#setUpBulk(1, address, length);
    const whole = data.length - (data.length % USB_PACKET);
    if (whole > 0) await this.#usb.bulkOut(data.slice(0, whole));
    if (whole < data.length) {
      const last = new Uint8Array(USB_PACKET);
      last.set(data.subarray(whole));
      await this.#usb.bulkOut(last);
    }
    await this.#bulkDone();
  }

  async readMemory(length: number): Promise<Bytes> {
    await this.#setUpBulk(0, MEMORY, length);
    const data = await this.#usb.bulkIn(length);
    if (data.length !== length) {
      throw new ScannerFault(
        'unexpected-answer',
        `The scanner sent ${data.length} of ${length} bytes.`
      );
    }
    await this.#bulkDone();
    return data;
  }

  /**
   * Reads the image while the scanner makes it. Keeps a few reads waiting so
   * the chip's memory never fills up, because a full memory stops the motor.
   * Resolves to false when `signal` ended it early. After that, or after a
   * failure, the caller must call {@link cancelImage}.
   */
  async readImage(
    target: Bytes,
    options: {
      signal?: AbortSignal;
      onBytes?: (received: number) => void;
      inFlight?: number;
    } = {}
  ): Promise<boolean> {
    const { signal, onBytes, inFlight = 4 } = options;
    await this.#setUpBulk(8, MEMORY, target.length);
    const waiting: { size: number; read: Promise<Bytes> }[] = [];
    const stopped = () => signal?.aborted ?? false;
    let asked = 0;
    const askMore = () => {
      while (!stopped() && asked < target.length && waiting.length < inFlight) {
        const size = Math.min(IMAGE_READ, target.length - asked);
        const read = this.#usb.bulkIn(size);
        // A later read can fail while an earlier one is still awaited.
        read.catch(() => undefined);
        waiting.push({ size, read });
        asked += size;
      }
    };
    let received = 0;
    askMore();
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const part = await next.read;
      if (part.length !== next.size) {
        if (stopped()) return false;
        throw new ScannerFault(
          'unexpected-answer',
          `The scanner sent ${part.length} of ${next.size} bytes.`
        );
      }
      target.set(part, received);
      received += part.length;
      onBytes?.(received);
      askMore();
    }
    if (received < target.length) return false;
    // The picture is whole by now, so a failure here must not throw it away.
    await this.#bulkDone().catch(() => undefined);
    return true;
  }

  /** Tells the chip to stop sending an image. */
  async cancelImage(): Promise<void> {
    await this.#out(
      { request: REQUEST_BUFFER, value: VALUE_CANCEL, index: 0 },
      Uint8Array.of(0)
    );
    await this.#bulkDone();
  }

  /** The two general-purpose writes that go with every set-up. */
  async writeGpio(): Promise<void> {
    for (const index of [0x10, 0x13]) {
      await this.#out(
        { request: REQUEST_BUFFER, value: VALUE_GPIO, index },
        Uint8Array.of(0x0c)
      );
    }
  }

  /** A status read that the recordings show when a scan ends. Its value is
   *  always zero there. */
  async readEndStatus(): Promise<void> {
    await this.#in({ request: REQUEST_BUFFER, value: VALUE_READ, index: 0 }, 1);
  }

  waitForSignal(limitMs: number): Promise<number | null> {
    return this.#usb.waitForSignal(limitMs);
  }

  now(): number {
    return this.#usb.now();
  }

  sleep(ms: number): Promise<void> {
    return this.#usb.sleep(ms);
  }

  async #setUpBulk(index: number, address: number, length: number) {
    await this.#out(
      { request: REQUEST_REGISTER, value: VALUE_SETUP_BULK, index },
      addressAndLength(address, length)
    );
  }

  async #bulkDone(): Promise<void> {
    await this.#in(
      { request: REQUEST_BUFFER, value: VALUE_READ, index: 0x18 },
      1
    );
  }

  /** Every request to the scanner is followed by a read of its answer. */
  async #out(setup: ControlSetup, data: Bytes): Promise<void> {
    await this.#usb.controlOut(setup, data);
    const [answer] = await this.#in(
      { request: REQUEST_BUFFER, value: VALUE_READ, index: 0x20 },
      1
    );
    if (answer !== ACCEPTED) {
      throw new ScannerFault(
        'unexpected-answer',
        `The scanner answered 0x${answer.toString(16)} instead of accepting.`
      );
    }
  }

  async #in(setup: ControlSetup, length: number): Promise<Bytes> {
    const answer = await this.#usb.controlIn(setup, length);
    if (answer.length !== length) {
      throw new ScannerFault(
        'unexpected-answer',
        `The scanner sent ${answer.length} bytes instead of ${length}.`
      );
    }
    return answer;
  }
}
