import { STATUS } from './gl845';
import { openOpticFilm8200i, OPTICFILM_8200I } from './opticfilm-8200i';
import { parseRecording } from './recording-file';
import { type Recording, ReplayTransport } from './replay-transport';
import type { ControlSetup, FilmScanner } from './types';

const RECORDING_URL = '/scanner/opticfilm-8200i-600dpi.bin';
/** How long each part of the demo takes. A real scan takes longer. */
const LAMP_MS = 1000;
const PICTURE_MS = 4000;
const RETURN_MS = 500;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function loadRecording(): Promise<Recording> {
  const response = await fetch(RECORDING_URL);
  if (!response.ok || !response.body) {
    throw new Error(`The demo recording did not load (${response.status}).`);
  }
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
  return parseRecording(
    new Uint8Array(await new Response(plain).arrayBuffer())
  );
}

/** Ends every answer, and is the whole of a one-byte one. */
const ACCEPTED = 0x55;
const isStatusRead = ({ request, index }: ControlSetup) =>
  request === 4 && index >> 8 === 0x41;
/** The request that ends an image early. No recording has one. */
const isCancel = ({ request, value }: ControlSetup) =>
  request === 0x0c && value === 0x8d;

/** Image bytes recorded before and after the carriage reaches the film. */
function recordedBytes({ steps }: Recording) {
  const atFilm = steps.findIndex((step) => step.t === 'ii');
  const bytes = { lamp: 0, picture: 0 };
  steps.forEach((step, i) => {
    if (step.t === 'bi') bytes[i < atFilm ? 'lamp' : 'picture'] += step.n;
  });
  return bytes;
}

/** Plays the recording at a pace that the eye can follow, and adds the two
 *  things it lacks: a stop half way, and the end of the carriage's way back. */
class DemoTransport extends ReplayTransport {
  readonly #bytes: ReturnType<typeof recordedBytes>;
  #atFilm = false;
  #stopped = false;
  #homeAt: number | null = null;
  /** Reads take turns, because the driver asks for several at once. */
  #turn: Promise<void> = Promise.resolve();

  constructor(recording: Recording) {
    super(recording);
    this.#bytes = recordedBytes(recording);
  }

  override async controlIn(setup: ControlSetup, length: number) {
    if (!this.#stopped && !this.finished) return super.controlIn(setup, length);
    if (isStatusRead(setup)) {
      this.#homeAt ??= performance.now() + RETURN_MS;
      const home = performance.now() >= this.#homeAt;
      return Uint8Array.of(home ? STATUS.atHome : STATUS.motorOn, ACCEPTED);
    }
    if (!this.#stopped) return super.controlIn(setup, length);
    const answer = new Uint8Array(length);
    answer[length - 1] = ACCEPTED;
    return answer;
  }

  override async controlOut(
    setup: ControlSetup,
    data: Uint8Array<ArrayBuffer>
  ) {
    if (isCancel(setup)) this.#stopped = true;
    if (!this.#stopped) await super.controlOut(setup, data);
  }

  override async bulkIn(length: number) {
    const share = this.#atFilm
      ? (PICTURE_MS * length) / this.#bytes.picture
      : (LAMP_MS * length) / this.#bytes.lamp;
    this.#turn = this.#turn.then(() => wait(share));
    await this.#turn;
    return super.bulkIn(length);
  }

  override async waitForSignal(limitMs: number) {
    this.#atFilm = true;
    return super.waitForSignal(limitMs);
  }

  override async sleep(ms: number) {
    await super.sleep(ms);
    if (this.#homeAt !== null) await wait(ms);
  }
}

/** The real driver, run against one recorded 600 dpi scan. */
export async function openDemoScanner(): Promise<FilmScanner> {
  const recording = await loadRecording();
  return {
    model: {
      ...OPTICFILM_8200I,
      name: 'Recorded OpticFilm 8200i',
      resolutions: [600],
      infrared: false,
    },
    // A recording plays once, so every scan starts a new one.
    scan: (request) =>
      openOpticFilm8200i(new DemoTransport(recording)).scan(request),
    async close() {
      // Nothing is open.
    },
  };
}
