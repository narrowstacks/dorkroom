import type { RecordedStep, Recording } from './replay-transport';

/** Opens a packed recording: header length, JSON header, bulk bytes. */
export function parseRecording(file: Uint8Array<ArrayBuffer>): Recording {
  const headerLength = new DataView(file.buffer, file.byteOffset).getUint32(
    0,
    true
  );
  const bulkStart = 4 + headerLength;
  // SAFETY: the file ships with the app and a test replays all of it.
  const header = JSON.parse(
    new TextDecoder().decode(file.subarray(4, bulkStart))
  ) as { steps: RecordedStep[] };
  return {
    steps: header.steps,
    bulk: (offset, length) =>
      file.subarray(bulkStart + offset, bulkStart + offset + length),
  };
}
