import type { ScanImage } from '../scanner/types';
import type { PhotoTags } from './photo-tags';

/** A finished scan with what the pages need to name and describe it. */
export interface ScanDocument {
  image: ScanImage;
  /** File name without an extension, e.g. `scan-1-3600dpi`. */
  name: string;
  /** The scanner it came from, for the saved file's description. */
  scannerName: string;
  /** What is known about the picture, for the files made from it. */
  tags?: PhotoTags;
}

let waiting: ScanDocument | null = null;

/**
 * Leave a scan for the negative inverter to pick up as it opens. Only the
 * reference moves, in memory: no copy, no encoding, nothing stored.
 */
export function offerScan(document: ScanDocument): void {
  waiting = document;
}

/** The scan left by {@link offerScan}, once. */
export function takeOfferedScan(): ScanDocument | null {
  const document = waiting;
  waiting = null;
  return document;
}
