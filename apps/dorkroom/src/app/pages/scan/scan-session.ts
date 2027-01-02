import type { ScanDocument } from '../../lib/scan/scan-document';
import { buildScanProxy, rotateScan } from '../../lib/scan/scan-pixels';
import { connectScanner, createDemoScanner } from '../../lib/scanner';
import {
  type FilmScanner,
  type ScanImage,
  type ScannerFailure,
  ScannerFault,
  type ScanProgress,
} from '../../lib/scanner/types';

/** Real hardware, or the demo that needs none. */
export type ScannerSource = 'usb' | 'demo';

/** Why the last step did not work, for the page to word. */
export type ScanProblem =
  ScannerFailure | 'picker-closed' | 'rotate' | 'dust' | 'failed';

export interface OpenScanner {
  scanner: FilmScanner;
  source: ScannerSource;
}

export interface ScanResult {
  document: ScanDocument;
  source: ScannerSource;
  /** Small copy to draw on the page, or null when there was no memory for
   *  one. The scan itself is whole. */
  preview: ImageData | null;
}

export interface ScanJob {
  progress: ScanProgress;
  /** What the person asked to stop: the scan, or only the dust removal once
   *  the picture itself is safe. */
  cancelling: 'scan' | 'dust' | null;
  /** True when a second, infrared pass follows the first. */
  twoPasses: boolean;
}

export interface ScanSessionState {
  /** What is being opened right now. */
  connecting: ScannerSource | null;
  open: OpenScanner | null;
  /** Chosen resolution; one the open scanner offers. */
  dpi: number;
  /** Ask for the infrared pass that finds dust, if the scanner can do it. */
  cleanDust: boolean;
  job: ScanJob | null;
  /** The one full scan kept in memory. */
  result: ScanResult | null;
  /** True while the result is being turned. */
  rotating: boolean;
  problem: ScanProblem | null;
  /** How the last scan ended, when it did not fail. */
  outcome: 'finished' | 'cancelled' | null;
}

/** Long edge of the picture shown after a scan. */
const PREVIEW_EDGE = 1200;

/** Picked first when the scanner offers it: fine detail, sensible file. */
const PREFERRED_DPI = 3600;

const INITIAL_STATE: ScanSessionState = {
  connecting: null,
  open: null,
  dpi: PREFERRED_DPI,
  cleanDust: false,
  job: null,
  result: null,
  rotating: false,
  problem: null,
  outcome: null,
};

const isNamed = (cause: unknown, name: string): cause is DOMException =>
  cause instanceof DOMException && cause.name === name;

/** A scan that took minutes must not be lost for want of a small copy. */
export const previewOf = (image: ScanImage) =>
  buildScanProxy(image, PREVIEW_EDGE)
    .then(({ pixels }) => pixels)
    .catch(() => null);

/** True once the picture is safe and only dust removal is left to stop. */
export const isPastPicture = ({ progress: { phase }, twoPasses }: ScanJob) =>
  twoPasses &&
  (phase === 'returning' || phase === 'infrared' || phase === 'cleaning');

/** How much of the bed the light bar has crossed. */
export function scannedShare({ progress, cancelling }: ScanJob): number {
  const { phase, fraction } = progress;
  if (cancelling) return 0;
  if (phase === 'scanning' || phase === 'infrared') return fraction ?? 0;
  return phase === 'returning' || phase === 'cleaning' ? 1 : 0;
}

/** Keep the tab from closing under a moving carriage without a question. */
export const confirmLeaving = (event: BeforeUnloadEvent) =>
  event.preventDefault();

export interface ScanSessionDeps {
  connect: () => Promise<FilmScanner>;
  demo: () => Promise<FilmScanner>;
}

/**
 * The scanner, the running scan and its result. It lives outside React so
 * that going to the negative inverter and back keeps the scanner open and
 * the last scan at hand, and a scan carries on while another page shows.
 */
export function createScanSession({ connect, demo }: ScanSessionDeps) {
  let state = INITIAL_STATE;
  let abort: AbortController | null = null;
  let scanCount = 0;
  const listeners = new Set<() => void>();

  const set = (change: Partial<ScanSessionState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  /** The scanner still needs switching off and on, whatever happens to the
   *  scan, so that message stays until the next connection. */
  const unresolved = () => (state.problem === 'dust' ? 'dust' : null);

  const closeScanner = async () => {
    const open = state.open;
    set({ open: null });
    try {
      await open?.scanner.close();
    } catch {
      // It is gone either way: unplugged, or already closed.
    }
  };

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async connect(source: ScannerSource) {
      if (state.connecting || state.open) return;
      set({ connecting: source, problem: null });
      try {
        const scanner = await (source === 'usb' ? connect() : demo());
        const { resolutions } = scanner.model;
        const dpi = resolutions.includes(state.dpi)
          ? state.dpi
          : (resolutions.findLast((v) => v <= PREFERRED_DPI) ?? resolutions[0]);
        set({ connecting: null, open: { scanner, source }, dpi });
      } catch (cause) {
        set({
          connecting: null,
          problem: isNamed(cause, 'NotFoundError')
            ? 'picker-closed'
            : cause instanceof ScannerFault
              ? cause.reason
              : 'failed',
        });
      }
    },

    async disconnect() {
      if (state.job) return;
      set({ problem: null, outcome: null });
      await closeScanner();
    },

    setDpi: (dpi: number) => set({ dpi }),

    setCleanDust: (cleanDust: boolean) => set({ cleanDust }),

    /** Scans a frame. Resolves with it, or with null when there is none. */
    async scan(): Promise<ScanResult | null> {
      if (!state.open || state.job) return null;
      const { scanner, source } = state.open;
      const { dpi } = state;
      const cleanDust = scanner.model.infrared && state.cleanDust;
      const controller = new AbortController();
      abort = controller;
      // The last scan goes before the next one starts: each can be 100 MB.
      set({
        result: null,
        problem: null,
        outcome: null,
        job: {
          progress: { phase: 'starting', fraction: null },
          cancelling: null,
          twoPasses: cleanDust,
        },
      });
      window.addEventListener('beforeunload', confirmLeaving);
      try {
        const image = await scanner.scan({
          dpi,
          cleanDust,
          signal: controller.signal,
          onProgress: (progress) => {
            if (state.job) set({ job: { ...state.job, progress } });
          },
        });
        const preview = await previewOf(image);
        const needsRestart = image.dust?.problem === 'infrared-pass';
        scanCount++;
        const name = `${source === 'demo' ? 'demo-' : ''}scan-${scanCount}-${image.dpi}dpi`;
        const result: ScanResult = {
          document: { image, name, scannerName: scanner.model.name },
          source,
          preview,
        };
        set({
          job: null,
          result,
          problem: needsRestart ? 'dust' : null,
          outcome: 'finished',
        });
        if (needsRestart) await closeScanner();
        return result;
      } catch (cause) {
        // Chrome also gives that name to a USB transfer that broke.
        if (controller.signal.aborted && isNamed(cause, 'AbortError')) {
          set({ job: null, outcome: 'cancelled' });
          return null;
        }
        const problem = cause instanceof ScannerFault ? cause.reason : 'failed';
        set({ job: null, problem });
        // The carriage may have stopped part way, so the next scan starts from
        // a scanner that was switched off and on and connected again.
        await closeScanner();
        return null;
      } finally {
        abort = null;
        window.removeEventListener('beforeunload', confirmLeaving);
      }
    },

    cancel() {
      if (!state.job || state.job.cancelling) return;
      const cancelling = isPastPicture(state.job) ? 'dust' : 'scan';
      set({ job: { ...state.job, cancelling } });
      abort?.abort();
    },

    /** Turn the result a quarter clockwise, full scan and preview alike. */
    async rotate() {
      const { result } = state;
      if (!result || state.rotating) return;
      set({ rotating: true, problem: unresolved() });
      try {
        const image = await rotateScan(result.document.image);
        const preview = await previewOf(image);
        // A new scan may have replaced this one meanwhile.
        if (state.result === result) {
          set({
            result: {
              ...result,
              document: { ...result.document, image },
              preview,
            },
          });
        }
      } catch {
        set({ problem: 'rotate' });
      } finally {
        set({ rotating: false });
      }
    },

    /** Hold this scan in place of the last one. */
    setResult: (result: ScanResult) => set({ result }),

    /** Let the last scan go and get ready for the next. */
    clearResult: () =>
      set({ result: null, problem: unresolved(), outcome: null }),
  };
}

export type ScanSession = ReturnType<typeof createScanSession>;

/** The page's session, one per tab. */
export const scanSession = createScanSession({
  connect: connectScanner,
  demo: createDemoScanner,
});
