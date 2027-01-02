/**
 * What the Scan page knows about a scanner. Drivers live beside this file and
 * never touch the page; the page never touches USB.
 *
 * This folder is web-only on purpose. The drivers are written from GPL-3.0
 * recordings and notes, and the iOS app's App Store exception covers only
 * code whose owners agreed to it, so nothing here belongs in
 * `packages/logic`.
 */

/** A finished scan: linear 16-bit samples, exactly as the scanner sent them. */
export interface ScanImage {
  width: number;
  height: number;
  /** Pixels per inch along both axes. */
  dpi: number;
  /** Interleaved R, G, B, row-major, `width * height * 3` samples. Linear
   *  light: 0 is no light, 65535 is the calibrated light of the bare lamp. */
  rgb: Uint16Array<ArrayBuffer>;
}

export type ScanPhase =
  | 'starting'
  | 'calibrating'
  | 'moving'
  | 'scanning'
  | 'returning';

export interface ScanProgress {
  phase: ScanPhase;
  /** Share of this phase done, 0..1, or null when it cannot be known. */
  fraction: number | null;
}

export interface ScanRequest {
  dpi: number;
  onProgress?: (progress: ScanProgress) => void;
  /** Stops the scan. The driver still sends the carriage home before the
   *  promise rejects with an `AbortError`. */
  signal?: AbortSignal;
}

/** Why a scan or a connection failed, for the page to word. */
export type ScannerFailure =
  | 'disconnected'
  | 'access-denied'
  | 'no-answer'
  | 'unexpected-answer'
  | 'calibration';

export class ScannerFault extends Error {
  readonly reason: ScannerFailure;

  constructor(reason: ScannerFailure, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ScannerFault';
    this.reason = reason;
  }
}

/** One USB control request, without its data. */
export interface ControlSetup {
  request: number;
  value: number;
  index: number;
}

/**
 * The few USB calls a driver needs. WebUSB implements it for a real scanner
 * and a recording implements it for tests and the demo.
 */
export interface ScannerTransport {
  /** Vendor request, device to host. */
  controlIn(
    setup: ControlSetup,
    length: number
  ): Promise<Uint8Array<ArrayBuffer>>;
  /** Vendor request, host to device. */
  controlOut(
    setup: ControlSetup,
    data: Uint8Array<ArrayBuffer>
  ): Promise<void>;
  bulkIn(length: number): Promise<Uint8Array<ArrayBuffer>>;
  bulkOut(data: Uint8Array<ArrayBuffer>): Promise<void>;
  /** Waits between status reads. A recording returns at once. */
  sleep(ms: number): Promise<void>;
  close(): Promise<void>;
}

export interface ScannerModel {
  id: string;
  name: string;
  vendorId: number;
  productId: number;
  /** Resolutions the driver offers, low to high. */
  resolutions: readonly number[];
}

/** An open scanner. One scan at a time. */
export interface FilmScanner {
  readonly model: ScannerModel;
  scan(request: ScanRequest): Promise<ScanImage>;
  close(): Promise<void>;
}
