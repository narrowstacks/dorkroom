import { SCAN_ROLL_STORAGE_KEY } from '@dorkroom/logic';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDirectory } from '../../../lib/scan/__tests__/fake-directory';
import { MAX_LOG_BYTES } from '../../../lib/scan/film-log';
import type { FilmScanner } from '../../../lib/scanner/types';
import {
  type FakeCanvasEnvironment,
  installFakeCanvas,
  syntheticNegative,
} from '../../negative-inverter/__tests__/fake-canvas';
import { describeProblem } from '../roll-copy';
import { createRollSession, findFrame, hasUnsaved } from '../roll-session';
import { createScanSession } from '../scan-session';

const scanner: FilmScanner = {
  model: {
    id: 'opticfilm-8200i',
    name: 'Plustek OpticFilm 8200i',
    vendorId: 0x07_b3,
    productId: 0x13_0d,
    resolutions: [600],
    infrared: false,
  },
  scan: async ({ dpi }) => ({
    width: 6,
    height: 4,
    dpi,
    rgb: new Uint16Array(6 * 4 * 3).fill(20_000),
  }),
  close: async () => {},
};

const shot = (frameNumber: number) => ({
  frameNumber,
  aperture: frameNumber * 2,
  place: 'Secret House',
  location: { latitude: 37.7749, longitude: -122.4194 },
});

interface LoggedRoll {
  id: string;
  name?: string;
  filmStockName?: string;
  iso?: number;
  notes?: string;
  startedAt?: string;
  shots: { frameNumber: number }[];
}

const filmLog = (...rolls: LoggedRoll[]) =>
  new Blob([JSON.stringify({ app: 'dorkroom', kind: 'film-log', rolls })]);

const HP5 = { id: 'hp5', filmStockName: 'HP5', shots: [1, 2, 3, 4].map(shot) };

let env: FakeCanvasEnvironment;
beforeEach(() => {
  env = installFakeCanvas(() => syntheticNegative(1, 1));
  localStorage.clear();
});
afterEach(() => {
  env.restore();
  vi.restoreAllMocks();
});

async function startRoll() {
  const disk = fakeDirectory();
  const scan = createScanSession({
    connect: async () => scanner,
    demo: async () => scanner,
  });
  await scan.connect('usb');
  const roll = createRollSession({
    scan,
    pickFolder: async () => disk.folder,
    download: () => {},
  });
  roll.setActive(true);
  await roll.chooseFolder();
  const textOf = async (name: string) =>
    new TextDecoder('latin1').decode(await disk.files.get(name)?.arrayBuffer());
  return { ...disk, scan, roll, textOf };
}

describe('the scan handed to the inverter', () => {
  it('has the name and details the frame has now, without a place once locations are off', async () => {
    const { roll } = await startRoll();
    await roll.openLog(filmLog(HP5));
    roll.setIncludeLocation(true);
    await roll.scanNext();
    expect((await roll.openFrame(1))?.tags?.location).toBeDefined();

    roll.setIncludeLocation(false);
    const document = await roll.openFrame(1);
    expect(document?.tags?.location).toBeUndefined();
    expect(JSON.stringify(document?.tags)).not.toContain('Secret');

    await roll.renumber(1, 3);
    expect(await roll.openFrame(3)).toMatchObject({
      name: 'HP5_frame-03',
      tags: { caption: 'HP5, frame 3', aperture: 6 },
    });
  });

  it('has no place either once the roll is off', async () => {
    const { roll, scan } = await startRoll();
    await roll.openLog(filmLog(HP5));
    roll.setIncludeLocation(true);
    await roll.scanNext();
    roll.setActive(false);
    const tags = scan.getState().result?.document.tags;
    expect(tags).toMatchObject({ caption: 'HP5, frame 1', aperture: 2 });
    expect(tags?.location).toBeUndefined();
  });
});

describe('a scan without a file', () => {
  it('keeps the roll on, and its warning about closing the tab', async () => {
    const { roll, control, files } = await startRoll();
    control.failAfter = 0;
    await roll.scanNext();
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    roll.setActive(false);
    expect(roll.getState().active).toBe(true);
    expect(hasUnsaved(roll.getState())).toBe(true);
    expect(unload()).toBe(true);
    control.failAfter = Number.POSITIVE_INFINITY;
    await roll.saveAgain();
    expect([...files.keys()]).toEqual(['roll_frame-01.tif']);
    expect(unload()).toBe(false);
    roll.setActive(false);
    expect(roll.getState().active).toBe(false);
  });
});

describe('a film log', () => {
  const anna = {
    ...HP5,
    iso: 1600,
    notes: 'Anna',
    startedAt: '2026-01-05T20:00:00Z',
  };
  const plain = { id: 'b', name: 'Grandma in Oslo', shots: [shot(5)] };

  it('fills in nothing until one of its rolls is chosen, and mixes none', async () => {
    const { roll } = await startRoll();
    roll.setCard({ film: 'Typed', notes: 'Mine' });
    const before = roll.getState().card;
    await roll.openLog(filmLog(anna, plain));
    expect(roll.getState()).toMatchObject({ card: before, log: null });
    roll.chooseLogRoll('hp5');
    expect(roll.getState().card).toMatchObject({ iso: '1600', notes: 'Anna' });
    roll.chooseLogRoll('b');
    expect(roll.getState().card).toEqual(before);
    expect(roll.getState().nextFrame).toBe(5);

    // Nor after the log was closed in between.
    roll.chooseLogRoll('hp5');
    roll.closeLog();
    await roll.openLog(filmLog(plain));
    expect(roll.getState().card).toEqual(before);
  });

  it('moves the next frame only while nobody has set it', async () => {
    const first = await startRoll();
    first.roll.setNextFrame(8);
    await first.roll.openLog(filmLog(HP5));
    expect(first.roll.getState().nextFrame).toBe(8);

    // A reload in the middle of the roll.
    const { roll } = await startRoll();
    expect(roll.getState()).toMatchObject({ nextFrame: 8, resumed: true });
    await roll.openLog(filmLog(HP5));
    expect(roll.getState().nextFrame).toBe(8);

    roll.startAtOne();
    await roll.openLog(filmLog(plain));
    expect(roll.getState().nextFrame).toBe(5);
  });

  it('leaves frames their exposure when it is closed, but no place', async () => {
    const { roll, textOf } = await startRoll();
    await roll.openLog(filmLog(HP5));
    roll.setIncludeLocation(true);
    await roll.scanNext();
    roll.closeLog();
    await roll.renumber(1, 9);
    expect((await roll.openFrame(9))?.tags?.aperture).toBe(2);
    expect(await textOf('HP5_frame-09.tif')).not.toContain('Secret');
  });

  it('is not even read when it is far too large', async () => {
    const { roll } = await startRoll();
    const file = filmLog(HP5);
    const read = vi.spyOn(file, 'text');
    Object.defineProperty(file, 'size', { value: MAX_LOG_BYTES + 1 });
    await roll.openLog(file);
    expect(read).not.toHaveBeenCalled();
    expect(roll.getState().problem).toEqual({ kind: 'log-large' });
  });
});

describe('writing details into saved files', () => {
  async function fourWithPlaces() {
    const session = await startRoll();
    await session.roll.openLog(filmLog(HP5));
    session.roll.setIncludeLocation(true);
    for (let n = 0; n < 4; n++) await session.roll.scanNext();
    session.roll.setIncludeLocation(false);
    return session;
  }

  it('carries on past a missing file and names its frame', async () => {
    const { roll, files, textOf } = await fourWithPlaces();
    files.delete('HP5_frame-02.tif');
    await roll.rewriteDetails();
    for (const name of files.keys()) {
      expect(await textOf(name)).not.toContain('Secret');
    }
    const { problem } = roll.getState();
    expect(problem).toEqual({ kind: 'rewrite', frames: [2], count: 3 });
    expect(problem && describeProblem(problem)).toMatch(
      /^Frame 2 still has the old details/
    );
  });

  it('stops at a full disk and names every frame left', async () => {
    const { roll, control } = await fourWithPlaces();
    control.failAfter = 0;
    await roll.rewriteDetails();
    const { problem } = roll.getState();
    expect(problem).toEqual({
      kind: 'rewrite-full',
      frames: [1, 2, 3, 4],
      count: 0,
    });
    expect(problem && describeProblem(problem)).toMatch(
      /^The disk is full.*Frames 1, 2, 3 and 4 still have/
    );
  });

  it('gives every file the same details, whatever changes meanwhile', async () => {
    const { roll, files, textOf } = await fourWithPlaces();
    const writing = roll.rewriteDetails();
    roll.setIncludeLocation(true);
    roll.setCard({ film: 'Other' });
    await writing;
    for (const name of files.keys()) {
      expect(await textOf(name)).not.toMatch(/Secret|Other/);
    }
  });

  it('counts an old file that a new number could not take away', async () => {
    const { roll, files, directory } = await startRoll();
    await roll.scanNext();
    vi.spyOn(directory, 'removeEntry').mockRejectedValue(
      new DOMException('denied', 'NotAllowedError')
    );
    await roll.renumber(1, 5);
    expect([...files.keys()]).toHaveLength(2);
    expect(findFrame(roll.getState().frames, 5)?.earlier).toEqual([
      'roll_frame-01.tif',
    ]);
    await roll.rewriteDetails();
    expect(roll.getState().notice).toMatchObject({ count: 1, left: 1 });
  });

  it('says which files it cannot reach', async () => {
    const { roll } = await startRoll();
    await roll.scanNext();
    await roll.scanAgain(1);
    expect(findFrame(roll.getState().frames, 1)).toMatchObject({
      fileName: 'roll_frame-01-2.tif',
      earlier: ['roll_frame-01.tif'],
    });
    expect(roll.getState().nextFrame).toBe(2);
    await roll.rewriteDetails();
    expect(roll.getState().notice).toEqual({
      kind: 'rewritten',
      count: 1,
      left: 1,
    });
  });
});

it('remembers the card and the next frame, and nothing of locations', async () => {
  const { roll } = await startRoll();
  await roll.openLog(filmLog(HP5));
  roll.setIncludeLocation(true);
  await roll.scanNext();
  const stored = localStorage.getItem(SCAN_ROLL_STORAGE_KEY);
  expect(stored).toContain('"nextFrame":2');
  expect(stored).not.toMatch(/Secret|37\.7|ocation/);
});
