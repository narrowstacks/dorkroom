import { createStorageManager, SCAN_ROLL_STORAGE_KEY } from '@dorkroom/logic';
import { z } from 'zod';
import { isoText, type LogRoll, readFilmLog } from '../../lib/scan/film-log';
import {
  frameFileStem,
  framePhotoTags,
  type RollDetails,
} from '../../lib/scan/photo-tags';
import type { ScanDocument } from '../../lib/scan/scan-document';
import {
  canPickFolder,
  pickScanFolder,
  type SavedScan,
  type ScanFolder,
} from '../../lib/scan/scan-folder';
import {
  type ScanFacts,
  scanTiff,
  scanTiffHeader,
} from '../../lib/scan/scan-tiff';
import { tiffPixels } from '../../lib/scan/tiff';
import { downscaleImageData } from '../negative-inverter/decode-image';
import { downloadBlob } from '../negative-inverter/export-positive';
import {
  confirmLeaving,
  previewOf,
  type ScannerSource,
  type ScanSession,
  scanSession,
} from './scan-session';

/** Where a frame's file is. A browser does not say whether a download went
 *  through, so `downloaded` is only what the page asked for. */
export type FrameState = 'saved' | 'downloaded' | 'unsaved' | 'skipped';

/** A scan without its samples: enough to write or read its file again. */
interface FrameScan extends ScanFacts {
  source: ScannerSource;
  scannedAt: Date;
}

export interface RollFrame {
  number: number;
  state: FrameState;
  scan: FrameScan | null;
  thumbnail: ImageData | null;
  fileName: string | null;
  bytes: number;
  /** The file, when it is in a folder that this page may read. */
  file: SavedScan | null;
}

/** Why the last step did not work, for the page to word. */
export type RollProblem =
  | 'save-denied'
  | 'save-full'
  | 'save-gone'
  | 'save'
  | 'folder'
  | 'read'
  | 'rewrite'
  | 'log'
  | 'number-taken';

/** What went well, for the page to say. */
export type RollNotice =
  | { kind: 'saved' | 'downloaded'; number: number; fileName: string }
  | { kind: 'skipped'; number: number }
  | { kind: 'renumbered'; number: number; fileName: string; renamed: boolean }
  | { kind: 'rewritten'; count: number }
  | { kind: 'log'; frames: number };

export interface RollSessionState {
  /** True when scans belong to a roll. */
  active: boolean;
  card: RollDetails;
  nextFrame: number;
  /** In order of number, one of each. */
  frames: readonly RollFrame[];
  /** The frame shown in detail. */
  selected: number | null;
  /** The frame whose full scan is, or will be, the scan session's result. */
  inMemory: number | null;
  busy: 'scanning' | 'saving' | 'opening' | 'rewriting' | null;
  canPickFolder: boolean;
  /** Null until the person has chosen. */
  saveTo: 'folder' | 'downloads' | null;
  folder: ScanFolder | null;
  /** Rolls in the film log that is open. */
  logRolls: readonly LogRoll[];
  log: LogRoll | null;
  /** Write places into files. Off until asked for, on every visit. */
  includeLocation: boolean;
  problem: RollProblem | null;
  notice: RollNotice | null;
}

const EMPTY_CARD: RollDetails = {
  film: '',
  camera: '',
  iso: '',
  date: '',
  notes: '',
};

export const MAX_FRAME = 999;
const THUMBNAIL_EDGE = 320;

const storedRollSchema = z.object({
  card: z.object({
    film: z.string(),
    camera: z.string(),
    iso: z.string(),
    date: z.string(),
    notes: z.string(),
  }),
  nextFrame: z.number().int().min(0).max(MAX_FRAME),
});
type StoredRoll = z.infer<typeof storedRollSchema>;

const storage = createStorageManager<StoredRoll>(SCAN_ROLL_STORAGE_KEY, {
  defaultValue: { card: EMPTY_CARD, nextFrame: 1 },
  validate: (value): value is StoredRoll =>
    storedRollSchema.safeParse(value).success,
});

const SAVE_PROBLEMS = new Map<string, RollProblem>([
  ['NotAllowedError', 'save-denied'],
  ['QuotaExceededError', 'save-full'],
  ['NotFoundError', 'save-gone'],
]);

export const findFrame = (frames: readonly RollFrame[], number: number) =>
  frames.find((frame) => frame.number === number);

/** True while the one full scan in memory has no file yet. */
export const hasUnsaved = ({ frames, inMemory }: RollSessionState) =>
  inMemory !== null && findFrame(frames, inMemory)?.state === 'unsaved';

/** A picture for the list, or none: never a reason to lose the scan. */
function thumbnailOf(preview: ImageData | null): ImageData | null {
  try {
    return preview && downscaleImageData(preview, THUMBNAIL_EDGE);
  } catch {
    return null;
  }
}

const withFrame = (frames: readonly RollFrame[], frame: RollFrame) =>
  [...frames.filter(({ number }) => number !== frame.number), frame].sort(
    (a, b) => a.number - b.number
  );

/** The next number with nothing on it. */
function freeNumberAfter(frames: readonly RollFrame[], number: number) {
  let next = number + 1;
  while (findFrame(frames, next)) next++;
  return Math.min(next, MAX_FRAME);
}

export interface RollSessionDeps {
  scan: ScanSession;
  /** Null where the browser cannot write to a folder. */
  pickFolder: (() => Promise<ScanFolder | null>) | null;
  download: (blob: Blob, fileName: string) => void;
}

/**
 * Scanning a roll, frame after frame. It sits on top of the scan session,
 * which still holds one full scan: each is saved as soon as it is done, and
 * what stays here is a small picture and the way back to the file.
 */
export function createRollSession({
  scan,
  pickFolder,
  download,
}: RollSessionDeps) {
  let state: RollSessionState = {
    active: false,
    ...storage.read(),
    frames: [],
    selected: null,
    inMemory: null,
    busy: null,
    canPickFolder: pickFolder !== null,
    saveTo: pickFolder ? null : 'downloads',
    folder: null,
    logRolls: [],
    log: null,
    includeLocation: false,
    problem: null,
    notice: null,
  };
  const listeners = new Set<() => void>();

  const set = (change: Partial<RollSessionState>) => {
    const { card, nextFrame } = state;
    state = { ...state, ...change };
    if (state.card !== card || state.nextFrame !== nextFrame) {
      storage.write({ card: state.card, nextFrame: state.nextFrame });
    }
    // A scan without a file is lost with the tab.
    if (state.busy || hasUnsaved(state)) {
      window.addEventListener('beforeunload', confirmLeaving);
    } else if (!scan.getState().job) {
      window.removeEventListener('beforeunload', confirmLeaving);
    }
    for (const listener of listeners) listener();
  };

  const tagsOf = (number: number, { scannedAt }: FrameScan) =>
    framePhotoTags({
      roll: state.card,
      number,
      log: state.log,
      includeLocation: state.includeLocation,
      scannedAt,
    });

  const stemOf = (number: number, { source }: FrameScan) =>
    `${source === 'demo' ? 'demo-' : ''}${frameFileStem(state.card.film, number)}`;

  /** Saves the scan in memory. It stays there whatever happens. */
  const saveInMemory = async () => {
    const number = state.inMemory;
    const { result } = scan.getState();
    const frame = number === null ? null : findFrame(state.frames, number);
    if (number === null || !result || !frame?.scan) return;
    set({ busy: 'saving', problem: null, notice: null });
    const tags = tagsOf(number, frame.scan);
    const stem = stemOf(number, frame.scan);
    const document: ScanDocument = { ...result.document, name: stem, tags };
    scan.setResult({ ...result, document });
    try {
      let saved: RollFrame;
      if (state.saveTo === 'folder' && state.folder) {
        const file = await state.folder.save(
          stem,
          scanTiffHeader(frame.scan, tags),
          tiffPixels(document.image.rgb)
        );
        const { fileName, bytes } = file;
        saved = { ...frame, state: 'saved', file, fileName, bytes };
      } else {
        const blob = scanTiff(document);
        const fileName = `${stem}.tif`;
        download(blob, fileName);
        saved = {
          ...frame,
          state: 'downloaded',
          file: null,
          fileName,
          bytes: blob.size,
        };
      }
      set({
        busy: null,
        frames: withFrame(state.frames, saved),
        notice: {
          kind: saved.file ? 'saved' : 'downloaded',
          number,
          fileName: saved.fileName ?? stem,
        },
      });
    } catch (cause) {
      set({
        busy: null,
        problem:
          (cause instanceof Error && SAVE_PROBLEMS.get(cause.name)) || 'save',
      });
    }
  };

  const applyLog = (log: LogRoll) => {
    const { card } = state;
    set({
      log,
      includeLocation: false,
      card: {
        film: log.film ?? card.film,
        camera: log.camera ?? card.camera,
        iso: isoText(log.iso) || card.iso,
        date: log.date ?? card.date,
        notes: log.notes ?? card.notes,
      },
      nextFrame:
        state.frames.length === 0 && log.frames.length > 0
          ? log.frames[0].number
          : state.nextFrame,
      problem: null,
      notice: { kind: 'log', frames: log.frames.length },
    });
  };

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Turning it off leaves the last scan on the page as a single one. */
    setActive(active: boolean) {
      if (state.busy) return;
      set({ active, inMemory: null, problem: null, notice: null });
    },

    setCard: (change: Partial<RollDetails>) =>
      set({ card: { ...state.card, ...change } }),

    setNextFrame: (nextFrame: number) => set({ nextFrame, notice: null }),

    async chooseFolder() {
      if (!pickFolder || state.busy) return;
      try {
        const folder = await pickFolder();
        if (!folder) return;
        set({ folder, saveTo: 'folder', problem: null });
      } catch {
        set({ problem: 'folder' });
        return;
      }
      if (hasUnsaved(state)) await saveInMemory();
    },

    async saveToDownloads() {
      if (state.busy) return;
      set({ saveTo: 'downloads', problem: null });
      if (hasUnsaved(state)) await saveInMemory();
    },

    /** Scans the next frame, saves it, and moves on. */
    async scanNext() {
      if (!state.saveTo || state.busy || hasUnsaved(state)) return;
      if (!scan.getState().open) return;
      const number = state.nextFrame;
      set({ busy: 'scanning', inMemory: number, problem: null, notice: null });
      const result = await scan.scan();
      if (!result) {
        set({ busy: null, inMemory: null });
        return;
      }
      const { width, height, dpi } = result.document.image;
      const frames = withFrame(state.frames, {
        number,
        state: 'unsaved',
        scan: {
          width,
          height,
          dpi,
          scannerName: result.document.scannerName,
          source: result.source,
          scannedAt: new Date(),
        },
        thumbnail: thumbnailOf(result.preview),
        fileName: null,
        bytes: 0,
        file: null,
      });
      set({
        frames,
        selected: number,
        nextFrame: freeNumberAfter(frames, number),
      });
      await saveInMemory();
    },

    /** Tries again with a scan that could not be saved, or sends another
     *  download of the one in memory. */
    async saveAgain() {
      if (!state.busy) await saveInMemory();
    },

    /** Leaves the next frame out. */
    skip() {
      const number = state.nextFrame;
      if (state.busy || findFrame(state.frames, number)) return;
      const frames = withFrame(state.frames, {
        number,
        state: 'skipped',
        scan: null,
        thumbnail: null,
        fileName: null,
        bytes: 0,
        file: null,
      });
      set({
        frames,
        selected: number,
        nextFrame: freeNumberAfter(frames, number),
        problem: null,
        notice: { kind: 'skipped', number },
      });
    },

    /** Goes on past a frame that has a scan already. */
    keepAndGoOn: () =>
      set({ nextFrame: freeNumberAfter(state.frames, state.nextFrame) }),

    select: (selected: number) => set({ selected }),

    /**
     * Gives a frame another number. A file in the folder is written again
     * under its new name, with the details of its new number, and only then is
     * the old one removed. A downloaded file is out of reach and stays as is.
     */
    async renumber(from: number, to: number) {
      const frame = findFrame(state.frames, from);
      if (!frame || state.busy || from === to) return;
      if (findFrame(state.frames, to)) {
        set({ problem: 'number-taken', notice: null });
        return;
      }
      set({ busy: 'rewriting', problem: null, notice: null });
      let renamed: RollFrame = { ...frame, number: to };
      let removed = true;
      try {
        if (frame.file && frame.scan) {
          const file = await frame.file.saveAs(
            stemOf(to, frame.scan),
            scanTiffHeader(frame.scan, tagsOf(to, frame.scan))
          );
          renamed = { ...renamed, file, fileName: file.fileName };
          removed = await frame.file.remove().then(
            () => true,
            () => false
          );
        }
      } catch {
        set({ busy: null, problem: 'rewrite' });
        return;
      }
      const frames = withFrame(
        state.frames.filter(({ number }) => number !== from),
        renamed
      );
      set({
        busy: null,
        frames,
        selected: to,
        inMemory: state.inMemory === from ? to : state.inMemory,
        nextFrame:
          state.nextFrame === to
            ? freeNumberAfter(frames, to)
            : state.nextFrame,
        notice: {
          kind: 'renumbered',
          number: to,
          fileName: renamed.fileName ?? '',
          renamed: renamed.file !== null && removed,
        },
      });
    },

    /** Writes the card and the film log into the files saved before they were
     *  filled in. */
    async rewriteDetails() {
      if (state.busy) return;
      set({ busy: 'rewriting', problem: null, notice: null });
      let count = 0;
      try {
        for (const { number, file, scan: facts } of state.frames) {
          if (!file || !facts) continue;
          // eslint-disable-next-line react-doctor/async-await-in-loop -- one large file at a time
          await file.rewrite(scanTiffHeader(facts, tagsOf(number, facts)));
          count++;
        }
        set({ busy: null, notice: { kind: 'rewritten', count } });
      } catch {
        set({ busy: null, problem: 'rewrite' });
      }
    },

    /**
     * A frame's full scan, for the inverter. An older one is read back from
     * its file and takes the place of the one in memory.
     */
    async openFrame(number: number): Promise<ScanDocument | null> {
      const { result } = scan.getState();
      if (state.inMemory === number && result) return result.document;
      const frame = findFrame(state.frames, number);
      if (!frame?.file || !frame.scan) return null;
      if (state.busy || hasUnsaved(state)) return null;
      set({ busy: 'opening', problem: null, notice: null });
      try {
        const { width, height, dpi, scannerName, source } = frame.scan;
        const pixels = await frame.file.readPixels();
        const rgb = tiffPixels(new Uint16Array(await pixels.arrayBuffer()));
        const image = { width, height, dpi, rgb };
        const document: ScanDocument = {
          image,
          name: frame.file.fileName.replace(/\.tif$/, ''),
          scannerName,
          tags: tagsOf(number, frame.scan),
        };
        scan.setResult({ document, source, preview: await previewOf(image) });
        set({ busy: null, inMemory: number });
        return document;
      } catch {
        set({ busy: null, problem: 'read' });
        return null;
      }
    },

    /** Reads a film log that the iOS app exported. */
    async openLog(file: Blob) {
      const rolls = await file.text().then(readFilmLog, () => null);
      if (!rolls?.length) {
        set({ problem: 'log', notice: null });
        return;
      }
      set({ logRolls: rolls });
      applyLog(rolls[0]);
    },

    chooseLogRoll(id: string) {
      const roll = state.logRolls.find((candidate) => candidate.id === id);
      if (roll) applyLog(roll);
    },

    /** Takes the film log away. The card keeps what it filled in. */
    closeLog: () =>
      set({ logRolls: [], log: null, includeLocation: false, notice: null }),

    setIncludeLocation: (includeLocation: boolean) => set({ includeLocation }),

    /** An empty list and card for the next roll. Files stay where they are,
     *  and the camera stays on the card. */
    startNew() {
      if (state.busy || hasUnsaved(state)) return;
      if (state.inMemory !== null) scan.clearResult();
      set({
        card: { ...EMPTY_CARD, camera: state.card.camera },
        nextFrame: 1,
        frames: [],
        selected: null,
        inMemory: null,
        logRolls: [],
        log: null,
        includeLocation: false,
        problem: null,
        notice: null,
      });
    },
  };
}

export type RollSession = ReturnType<typeof createRollSession>;

/** The page's roll, one per tab. */
export const rollSession = createRollSession({
  scan: scanSession,
  pickFolder: canPickFolder() ? pickScanFolder : null,
  download: downloadBlob,
});
