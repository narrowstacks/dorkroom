/** How the Scan page reaches a scanner. */
import { openDemoScanner } from './demo-scanner';
import { openOpticFilm8200i, OPTICFILM_8200I } from './opticfilm-8200i';
import type { FilmScanner } from './types';
import { openWebUsb, pickScanner } from './webusb-transport';

/**
 * Ask the browser for a scanner and open it. Must be called from a click, as
 * WebUSB only shows its picker then.
 *
 * Rejects with the browser's own `NotFoundError` when the person closes the
 * picker, and with a `ScannerFault` for everything else.
 */
export async function connectScanner(): Promise<FilmScanner> {
  const device = await pickScanner(OPTICFILM_8200I);
  return openOpticFilm8200i(await openWebUsb(device));
}

/** A scanner that replays a recording through the real driver. */
export const createDemoScanner = (): Promise<FilmScanner> => openDemoScanner();
