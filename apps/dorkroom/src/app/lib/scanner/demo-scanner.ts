import { STATUS } from './gl845';
import { openOpticFilm8200i, OPTICFILM_8200I } from './opticfilm-8200i';
import { parseRecording } from './recording-file';
import { type Recording, ReplayTransport } from './replay-transport';
import type { ControlSetup, FilmScanner } from './types';

const RECORDING_URL = '/scanner/opticfilm-8200i-600dpi.bin';
/** Slows image reads to a pace that the eye can follow. */
const READ_PAUSE_MS = 60;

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

/** Register 0x41 with the carriage at home and the motor off. */
const AT_HOME = Uint8Array.of(STATUS.atHome, 0x55);
const isStatusRead = ({ request, index }: ControlSetup) =>
  request === 4 && index >> 8 === 0x41;

class DemoTransport extends ReplayTransport {
  override async controlIn(setup: ControlSetup, length: number) {
    // The recording stops before the carriage is back.
    if (this.finished && isStatusRead(setup)) return AT_HOME.slice();
    return super.controlIn(setup, length);
  }

  override async bulkIn(length: number) {
    await new Promise((resolve) => setTimeout(resolve, READ_PAUSE_MS));
    return super.bulkIn(length);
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
