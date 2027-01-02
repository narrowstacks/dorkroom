import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { scanPlan, ScanRun } from '../opticfilm-8200i';
import { parseRecording } from '../recording-file';
import {
  type CalibrationDifference,
  type RecordedStep,
  type Recording,
  ReplayMismatch,
  ReplayTransport,
} from '../replay-transport';

const SHIPPED = join(
  import.meta.dirname,
  '../../../../../public/scanner/opticfilm-8200i-600dpi.bin'
);

/** sha256 of the picture bytes in the original capture, worked out by a
 *  separate reader that shares no code with the driver. */
const SHIPPED_IMAGE =
  '2de2fb2b3330b96f7a2b5653c18e74f6dba642402ee943de4c44db080b631155';

const sha256 = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

async function replay(recording: Recording, dpi: number, lines?: number) {
  const differences: CalibrationDifference[] = [];
  const stop = new AbortController();
  const usb = new ReplayTransport(recording, {
    onDifference: (difference) => differences.push(difference),
    onImageEnd: () => stop.abort(),
  });
  const run = new ScanRun(usb, scanPlan(dpi, lines));
  await run.start();
  await run.calibrate();
  await run.moveToFilm();
  const image = await run.scan({ signal: stop.signal });
  return { image, usb, differences };
}

const shipped = () =>
  parseRecording(new Uint8Array(gunzipSync(readFileSync(SHIPPED))));

describe('a recorded 600 dpi scan', () => {
  it('gets every recorded command and gives the recorded picture', async () => {
    const { image, usb, differences } = await replay(shipped(), 600);

    expect(usb.finished).toBe(true);
    expect(image && sha256(image)).toBe(SHIPPED_IMAGE);
    expect(differences.filter(({ what }) => what === 'shading')).toEqual([]);
  });

  it('refuses a driver that asks for another resolution', async () => {
    await expect(replay(shipped(), 900)).rejects.toThrow(ReplayMismatch);
  });

  it('refuses a picture of another length', async () => {
    await expect(replay(shipped(), 600, 1208)).rejects.toThrow(ReplayMismatch);
  });
});

/**
 * More recordings are too large for the repository. Point SCANNER_RECORDINGS
 * at a folder of `name.json`, `name.bin` and `name.ref.json` to replay them.
 */
const folder = process.env.SCANNER_RECORDINGS;
const names =
  folder && existsSync(folder)
    ? readdirSync(folder)
        .filter((file) => file.endsWith('.json') && !file.includes('.ref.'))
        .map((file) => file.replace(/\.json$/, ''))
    : [];

describe.skipIf(names.length === 0)('more recordings', () => {
  it.each(names)('%s', async (name) => {
    const at = join(folder ?? '', name);
    // SAFETY: local files that the referee's extraction script wrote.
    const { ops, request } = JSON.parse(readFileSync(`${at}.json`, 'utf8')) as {
      ops: RecordedStep[];
      request: { dpi: number; lines: number; infrared: boolean };
    };
    // SAFETY: as above.
    const reference = JSON.parse(readFileSync(`${at}.ref.json`, 'utf8')) as {
      sha256: string;
      complete: boolean;
    };
    const data = readFileSync(`${at}.bin`);
    const { image, usb, differences } = await replay(
      { steps: ops, bulk: (o, n) => data.subarray(o, o + n) },
      request.dpi,
      request.lines
    );
    console.info(
      name,
      JSON.stringify(
        differences.map((d) => [d.what, d.at, d.recorded, d.sent]).slice(0, 40)
      )
    );
    expect(usb.finished).toBe(true);
    if (reference.complete) {
      expect(image && sha256(image)).toBe(reference.sha256);
    } else {
      expect(image).toBeNull();
    }
    expect(differences.filter(({ what }) => what === 'shading')).toEqual([]);
  });
});
