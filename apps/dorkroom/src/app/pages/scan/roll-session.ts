import { createStorageManager, SCAN_ROLL_STORAGE_KEY } from '@dorkroom/logic';
import { z } from 'zod';
import {
  isoText,
  type LogRoll,
  MAX_LOG_BYTES,
  readFilmLog,
} from '../../lib/scan/film-log';
import {
  frameFileStem,
  framePhotoTags,
  type LoggedFrame,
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
  /** What the film log said when the file was written, so that it outlives
   *  the log. */
  logged: LoggedFrame | null;
  /** Files of earlier scans of this frame. They stay where they are. */
  earlier: readonly string[];
}

/** Why the last step did not work, for the page to word. */
export type RollProblem =
  | {
      kind:
        | 'save-denied'
        | 'save-full'
        | 'save-gone'
        | 'save'
        | 'folder'
        | 'read'
        | 'renumber'
        | 'number-taken'
        | 'log'
        | 'log-large';
    }
  | {
      kind: 'rewrite' | 'rewrite-denied' | 'rewrite-full';
      /** The frames whose files still have the old details. */
      frames: readonly number[];
      /** How many files took the new ones. */
      count: number;
    };

/** What went well, for the page to say. */
export type RollNotice =
  | {
      kind: 'saved' | 'downloaded';
      number: number;
      fileName: string;
      /** The file of the scan that this one follows. */
      earlier: string | undefined;
    }
  | { kind: 'skipped' | 'next'; number: number }
  | { kind: 'renumbered'; number: number; fileName: string; renamed: boolean }
  | {
      kind: 'rewritten';
      count: number;
      /** Files out of reach: downloads, and earlier scans of a frame. */
      left: number;
    }
  | { kind: 'folder'; name: string }
  | { kind: 'log'; frames: number }
  | { kind: 'log-rolls'; rolls: number }
  | { kind: 'downloads' | 'new-roll' | 'log-closed' };

export interface RollSessionState {
  /** True when scans belong to a roll. */
  active: boolean;
  card: RollDetails;
  nextFrame: number;
  /** True while `nextFrame` is one that an earlier visit left behind. */
  resumed: boolean;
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

const cardSchema = z.object({
  film: z.string(),
  camera: z.string(),
  iso: z.string(),
  date: z.string(),
  notes: z.string(),
});
const storedRollSchema = z.object({
  card: cardSchema,
  /** The card without what a film log filled in. */
  typed: cardSchema,
  nextFrame: z.number().int().min(0).max(MAX_FRAME),
});
type StoredRoll = z.infer<typeof storedRollSchema>;

const storage = createStorageManager<StoredRoll>(SCAN_ROLL_STORAGE_KEY, {
  defaultValue: { card: EMPTY_CARD, typed: EMPTY_CARD, nextFrame: 1 },
  validate: (value): value is StoredRoll =>
    storedRollSchema.safeParse(value).success,
});

const SAVE_PROBLEMS = new Map<string, RollProblem>([
  ['NotAllowedError', { kind: 'save-denied' }],
  ['QuotaExceededError', { kind: 'save-full' }],
  ['NotFoundError', { kind: 'save-gone' }],
]);

/** What would stop every other file as well, by the browser's name for it. */
const REWRITE_STOPPERS = new Map<string, 'rewrite-denied' | 'rewrite-full'>([
  ['NotAllowedError', 'rewrite-denied'],
  ['QuotaExceededError', 'rewrite-full'],
]);

const nameOf = (cause: unknown) => (cause instanceof Error ? cause.name : '');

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
export function freeNumberAfter(frames: readonly RollFrame[], number: number) {
  let next = number + 1;
  while (findFrame(frames, next)) next++;
  return Math.min(next, MAX_FRAME);
}

/** What a frame's file is called, before `.tif`. */
export const scanFileStem = (
  source: ScannerSource,
  film: string,
  number: number
) => `${source === 'demo' ? 'demo-' : ''}${frameFileStem(film, number)}`;

/** A frame that has no scan. */
const emptyFrame = (number: number): RollFrame => ({
  number,
  state: 'skipped',
  scan: null,
  thumbnail: null,
  fileName: null,
  bytes: 0,
  file: null,
  logged: null,
  earlier: [],
});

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
  const stored = storage.read();
  /** The card without what a film log filled in, so that the next roll of the
   *  log does not take over the notes of this one. */
  let { typed } = stored;
  /** True until a person, a scan or an earlier visit has settled the number. */
  let isDefaultNumber = stored.nextFrame === 1;
  let state: RollSessionState = {
    active: false,
    card: stored.card,
    nextFrame: stored.nextFrame,
    resumed: !isDefaultNumber,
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
      storage.write({ card: state.card, typed, nextFrame: state.nextFrame });
    }
    // A scan without a file is lost with the tab.
    if (state.busy || hasUnsaved(state)) {
      window.addEventListener('beforeunload', confirmLeaving);
    } else if (!scan.getState().job) {
      window.removeEventListener('beforeunload', confirmLeaving);
    }
    for (const listener of listeners) listener();
  };

  /** What is known of a frame: from the open log by its number, or else what
   *  its file was given. */
  const loggedOf = ({ number, logged }: RollFrame): LoggedFrame | null =>
    state.log
      ? {
          frame: state.log.frames.find((entry) => entry.number === number),
          cameraMaker: state.log.cameraMaker,
        }
      : logged;

  const tagsOf = (frame: RollFrame, { scannedAt }: FrameScan) =>
    framePhotoTags({
      roll: state.card,
      number: frame.number,
      logged: loggedOf(frame),
      includeLocation: state.includeLocation,
      scannedAt,
    });

  const stemOf = (number: number, { source }: FrameScan) =>
    scanFileStem(source, state.card.film, number);

  /** The scan in memory under the name and details that its frame has now. */
  const describedAnew = (document: ScanDocument): ScanDocument => {
    const frame =
      state.inMemory === null ? null : findFrame(state.frames, state.inMemory);
    if (!frame?.scan) return document;
    return {
      ...document,
      name:
        frame.file?.fileName.replace(/\.tif$/, '') ??
        stemOf(frame.number, frame.scan),
      tags: tagsOf(frame, frame.scan),
    };
  };

  /** Saves the scan in memory. It stays there whatever happens. */
  const saveInMemory = async () => {
    const number = state.inMemory;
    const { result } = scan.getState();
    const frame = number === null ? null : findFrame(state.frames, number);
    if (number === null || !result || !frame?.scan) return;
    set({ busy: 'saving', problem: null, notice: null });
    const tags = tagsOf(frame, frame.scan);
    const logged = loggedOf(frame);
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
        saved = { ...frame, state: 'saved', file, fileName, bytes, logged };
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
          logged,
        };
      }
      set({
        busy: null,
        frames: withFrame(state.frames, saved),
        notice: {
          kind: saved.file ? 'saved' : 'downloaded',
          number,
          fileName: saved.fileName ?? stem,
          earlier: saved.earlier.at(-1),
        },
      });
    } catch (cause) {
      set({
        busy: null,
        problem: SAVE_PROBLEMS.get(nameOf(cause)) ?? { kind: 'save' },
      });
    }
  };

  const applyLog = (log: LogRoll) => {
    set({
      log,
      includeLocation: false,
      card: {
        film: log.film ?? typed.film,
        camera: log.camera ?? typed.camera,
        iso: isoText(log.iso) || typed.iso,
        date: log.date ?? typed.date,
        notes: log.notes ?? typed.notes,
      },
      nextFrame: isDefaultNumber
        ? (log.frames.at(0)?.number ?? 1)
        : state.nextFrame,
      problem: null,
      notice: { kind: 'log', frames: log.frames.length },
    });
  };

  const goTo = (nextFrame: number) => {
    isDefaultNumber = false;
    set({
      nextFrame,
      resumed: false,
      problem: null,
      notice: { kind: 'next', number: nextFrame },
    });
  };

  /** Scans a frame, saves it, and moves on if it was the next one. */
  const scanFrame = async (number: number) => {
    if (!state.saveTo || state.busy || hasUnsaved(state)) return;
    if (!scan.getState().open) return;
    set({
      busy: 'scanning',
      inMemory: number,
      selected: null,
      problem: null,
      notice: null,
    });
    const result = await scan.scan();
    if (!result) {
      set({ busy: null, inMemory: null });
      return;
    }
    isDefaultNumber = false;
    const before = findFrame(state.frames, number);
    const { width, height, dpi } = result.document.image;
    const frames = withFrame(state.frames, {
      ...emptyFrame(number),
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
      logged: before?.logged ?? null,
      earlier: [
        ...(before?.earlier ?? []),
        ...(before?.fileName ? [before.fileName] : []),
      ],
    });
    set({
      frames,
      resumed: false,
      nextFrame:
        number === state.nextFrame
          ? freeNumberAfter(frames, number)
          : state.nextFrame,
    });
    await saveInMemory();
  };

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Turning it off leaves the last scan on the page as a single one, and
     *  locations off. It waits for a scan that has no file yet, which would
     *  otherwise lose its place. */
    setActive(active: boolean) {
      if (state.busy || hasUnsaved(state)) return;
      set({ includeLocation: false });
      const { result } = scan.getState();
      if (result && state.inMemory !== null) {
        scan.setResult({ ...result, document: describedAnew(result.document) });
      }
      set({ active, inMemory: null, problem: null, notice: null });
    },

    setCard(change: Partial<RollDetails>) {
      typed = { ...typed, ...change };
      set({ card: { ...state.card, ...change } });
    },

    /** The number as it is typed, so without a word about it. */
    setNextFrame(nextFrame: number) {
      isDefaultNumber = false;
      set({ nextFrame, resumed: false, notice: null });
    },

    /** Picks the frame to scan next, one that has a scan included. */
    goTo,

    /** Leaves the number of an earlier visit behind. */
    startAtOne() {
      goTo(1);
      isDefaultNumber = true;
    },

    async chooseFolder() {
      if (!pickFolder || state.busy) return;
      try {
        const folder = await pickFolder();
        if (!folder) return;
        set({
          folder,
          saveTo: 'folder',
          problem: null,
          notice: { kind: 'folder', name: folder.name },
        });
      } catch {
        set({ problem: { kind: 'folder' }, notice: null });
        return;
      }
      if (hasUnsaved(state)) await saveInMemory();
    },

    async saveToDownloads() {
      if (state.busy) return;
      set({
        saveTo: 'downloads',
        problem: null,
        notice: { kind: 'downloads' },
      });
      if (hasUnsaved(state)) await saveInMemory();
    },

    scanNext: () => scanFrame(state.nextFrame),

    /** Scans a frame once more. Its earlier file stays as well. */
    scanAgain: scanFrame,

    /** Tries again with a scan that could not be saved, or sends another
     *  download of the one in memory. */
    async saveAgain() {
      if (!state.busy) await saveInMemory();
    },

    /** Leaves the next frame out. */
    skip() {
      const number = state.nextFrame;
      if (state.busy || findFrame(state.frames, number)) return;
      const frames = withFrame(state.frames, emptyFrame(number));
      isDefaultNumber = false;
      set({
        frames,
        resumed: false,
        selected: null,
        nextFrame: freeNumberAfter(frames, number),
        problem: null,
        notice: { kind: 'skipped', number },
      });
    },

    /** Goes on past a frame that has a scan already. */
    keepAndGoOn: () => goTo(freeNumberAfter(state.frames, state.nextFrame)),

    select: (selected: number | null) => set({ selected }),

    /**
     * Gives a frame another number. A file in the folder is written again
     * under its new name, with the details of its new number, and only then is
     * the old one removed. A downloaded file is out of reach and stays as is.
     */
    async renumber(from: number, to: number) {
      const frame = findFrame(state.frames, from);
      if (!frame || state.busy || from === to) return;
      if (findFrame(state.frames, to)) {
        set({ problem: { kind: 'number-taken' }, notice: null });
        return;
      }
      set({ busy: 'rewriting', problem: null, notice: null });
      let renamed: RollFrame = { ...frame, number: to };
      renamed = { ...renamed, logged: loggedOf(renamed) };
      let removed = true;
      try {
        if (frame.file && frame.scan) {
          const file = await frame.file.saveAs(
            stemOf(to, frame.scan),
            scanTiffHeader(frame.scan, tagsOf(renamed, frame.scan))
          );
          renamed = { ...renamed, file, fileName: file.fileName };
          removed = await frame.file.remove().then(
            () => true,
            () => false
          );
          if (!removed) {
            // Still in the folder with its old details, so not to be forgotten.
            const left = frame.file.fileName;
            renamed = { ...renamed, earlier: [...renamed.earlier, left] };
          }
        }
      } catch {
        set({ busy: null, problem: { kind: 'renumber' } });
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

    /**
     * Writes the card and the film log into the files saved before they were
     * filled in. A file that is gone or changed is passed over and named
     * afterwards; only a full disk or a lost permission stops the rest.
     */
    async rewriteDetails() {
      if (state.busy) return;
      set({ busy: 'rewriting', problem: null, notice: null });
      // Worked out before the first write, so that every file gets the same
      // card, log and choice about locations.
      const jobs = state.frames.flatMap((frame) =>
        frame.file && frame.scan
          ? [
              {
                file: frame.file,
                header: scanTiffHeader(frame.scan, tagsOf(frame, frame.scan)),
                updated: { ...frame, logged: loggedOf(frame) },
              },
            ]
          : []
      );
      const pending = new Set(jobs.map(({ updated }) => updated.number));
      const total = pending.size;
      let stopper: 'rewrite-denied' | 'rewrite-full' | undefined;
      for (const { file, header, updated } of jobs) {
        try {
          // eslint-disable-next-line react-doctor/async-await-in-loop -- one large file at a time
          await file.rewrite(header);
        } catch (cause) {
          stopper = REWRITE_STOPPERS.get(nameOf(cause));
          if (stopper) break;
          continue;
        }
        pending.delete(updated.number);
        set({ frames: withFrame(state.frames, updated) });
      }
      const count = total - pending.size;
      if (pending.size > 0) {
        set({
          busy: null,
          problem: { kind: stopper ?? 'rewrite', frames: [...pending], count },
        });
        return;
      }
      const left = state.frames.reduce(
        (sum, { state: where, earlier }) =>
          sum + earlier.length + (where === 'downloaded' ? 1 : 0),
        0
      );
      set({ busy: null, notice: { kind: 'rewritten', count, left } });
    },

    /**
     * A frame's full scan, for the inverter. An older one is read back from
     * its file and takes the place of the one in memory.
     */
    async openFrame(number: number): Promise<ScanDocument | null> {
      const { result } = scan.getState();
      if (state.inMemory === number && result) {
        return describedAnew(result.document);
      }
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
          tags: tagsOf(frame, frame.scan),
        };
        scan.setResult({ document, source, preview: await previewOf(image) });
        set({ busy: null, inMemory: number });
        return document;
      } catch {
        set({ busy: null, problem: { kind: 'read' } });
        return null;
      }
    },

    /** Reads a film log that the iOS app exported. With several rolls in it,
     *  nothing is filled in until one is chosen. */
    async openLog(file: Blob) {
      if (file.size > MAX_LOG_BYTES) {
        set({ problem: { kind: 'log-large' }, notice: null });
        return;
      }
      const rolls = await file.text().then(readFilmLog, () => null);
      if (!rolls?.length) {
        set({ problem: { kind: 'log' }, notice: null });
        return;
      }
      set({
        logRolls: rolls,
        log: null,
        includeLocation: false,
        problem: null,
        notice: { kind: 'log-rolls', rolls: rolls.length },
      });
      if (rolls.length === 1) applyLog(rolls[0]);
    },

    chooseLogRoll(id: string) {
      const roll = state.logRolls.find((candidate) => candidate.id === id);
      if (roll) applyLog(roll);
    },

    /** Takes the film log away. The card keeps what it filled in, and frames
     *  that were saved with it keep their exposure. */
    closeLog: () =>
      set({
        logRolls: [],
        log: null,
        includeLocation: false,
        problem: null,
        notice: { kind: 'log-closed' },
      }),

    setIncludeLocation: (includeLocation: boolean) => set({ includeLocation }),

    /** An empty list and card for the next roll. Files stay where they are,
     *  and the camera stays on the card. */
    startNew() {
      if (state.busy || hasUnsaved(state)) return;
      if (state.inMemory !== null) scan.clearResult();
      typed = { ...EMPTY_CARD, camera: state.card.camera };
      isDefaultNumber = true;
      set({
        card: typed,
        nextFrame: 1,
        resumed: false,
        frames: [],
        selected: null,
        inMemory: null,
        logRolls: [],
        log: null,
        includeLocation: false,
        problem: null,
        notice: { kind: 'new-roll' },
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
