import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, strFromU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { memoryFolder, sourceOf, utf8 } from '@/test/backup-device';
import { crc32 } from './crc32';
import {
  type ByteSink,
  type ByteSource,
  createZipWriter,
  extractEntry,
  readZipEntries,
  ZipError,
} from './zip';

const now = new Date('2027-01-02T12:00:00');

async function zipOf(files: Record<string, Uint8Array>): Promise<Uint8Array> {
  const folder = memoryFolder();
  const writer = createZipWriter(folder.create('a.zip'), now);
  for (const [name, bytes] of Object.entries(files)) {
    await writer.add(name, sourceOf(bytes));
  }
  writer.finish();
  return folder.files.get('a.zip') ?? new Uint8Array(0);
}

async function extract(
  zip: Uint8Array,
  name: string
): Promise<Uint8Array | undefined> {
  const source = sourceOf(zip);
  const entry = readZipEntries(source).find((item) => item.name === name);
  if (!entry) return undefined;
  const out = memoryFolder();
  await extractEntry(source, entry, out.create('x'));
  return out.files.get('x');
}

const noise = (length: number): Uint8Array =>
  Uint8Array.from({ length }, (_, i) => (i * 31 + (i >> 8) * 7) & 255);

const failureOf = async (work: () => void | Promise<void>): Promise<string> => {
  try {
    await work();
  } catch (error) {
    return error instanceof ZipError ? error.failure : String(error);
  }
  return 'none';
};
const list = (zip: Uint8Array) => () => void readZipEntries(sourceOf(zip));
const extractIt = (zip: Uint8Array, name: string) => async () =>
  void (await extract(zip, name));

describe('crc32', () => {
  it('matches the standard check value, in one piece or several', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
    expect(crc32(utf8('6789'), crc32(utf8('12345')))).toBe(0xcbf43926);
  });

  it('gives the same answer for an unaligned view', () => {
    const bytes = noise(1003);
    const shifted = new Uint8Array(1004);
    shifted.set(bytes, 1);
    expect(crc32(shifted.subarray(1))).toBe(crc32(bytes));
  });
});

describe('zip', () => {
  it('reads back what it wrote, across chunk sizes', async () => {
    const big = noise(2.5 * 1024 * 1024);
    const zip = await zipOf({
      'film-log.json': utf8('{"a":"é"}'),
      'photos/big.jpg': big,
      'photos/empty.jpg': new Uint8Array(0),
      'photos/ü.jpg': utf8('u'),
    });
    expect(readZipEntries(sourceOf(zip)).map((e) => [e.name, e.size])).toEqual([
      ['film-log.json', 10],
      ['photos/big.jpg', big.length],
      ['photos/empty.jpg', 0],
      ['photos/ü.jpg', 1],
    ]);
    const read = (await extract(zip, 'photos/big.jpg')) ?? new Uint8Array(0);
    // Not `toEqual`, which takes seconds on megabytes.
    expect(Buffer.compare(read, big)).toBe(0);
    expect(await extract(zip, 'photos/empty.jpg')).toHaveLength(0);
  });

  it('writes an archive other programs accept', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dorkroom-zip-'));
    try {
      const path = join(dir, 'a.zip');
      writeFileSync(path, await zipOf({ 'a.txt': utf8('a'), 'p/b': noise(9) }));
      const test =
        'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(",".join(z.namelist()))';
      const names = execFileSync('python3', ['-I', '-c', test, path]);
      expect(names.toString().trim()).toBe('a.txt,p/b');
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('reads compressed entries, as a computer writes them', async () => {
    const text = utf8('hello '.repeat(100_000));
    const zip = zipSync({ 'folder/a.txt': text }, { level: 9 });
    expect(await extract(zip, 'folder/a.txt')).toEqual(text);
  });

  it('writes and reads past 4 GB', async () => {
    // A sparse file: only what is not photo data is kept.
    const kept: { at: number; bytes: Uint8Array }[] = [];
    let size = 0;
    const writer = createZipWriter(
      {
        write: (bytes) => {
          if (bytes.length < 100_000) kept.push({ at: size, bytes });
          size += bytes.length;
        },
        patch: (at, bytes) => void kept.push({ at, bytes }),
      },
      now
    );
    const block = new Uint8Array(1024 * 1024);
    const huge = (length: number): ByteSource => ({
      size: length,
      read: (offset, count) =>
        block.subarray(0, Math.min(count, length - offset)),
    });
    const two = 2.2 * 1024 ** 3;
    await writer.add('a', huge(Math.floor(two)));
    await writer.add('b', huge(Math.floor(two)));
    await writer.add('last', sourceOf(utf8('the end')));
    writer.finish();
    const source: ByteSource = {
      size,
      read: (offset, length) => {
        const out = new Uint8Array(length);
        for (const { at, bytes } of kept) {
          const from = Math.max(at, offset);
          const to = Math.min(at + bytes.length, offset + length);
          if (from < to)
            out.set(bytes.subarray(from - at, to - at), from - offset);
        }
        return out;
      },
    };
    const entries = readZipEntries(source);
    expect(entries.map((entry) => entry.name)).toEqual(['a', 'b', 'last']);
    const last = entries[2];
    expect(last?.headerOffset).toBeGreaterThan(0xffffffff);
    const out = memoryFolder();
    if (last) await extractEntry(source, last, out.create('x'));
    expect(strFromU8(out.files.get('x') ?? new Uint8Array(0))).toBe('the end');
  }, 120_000);
});

describe('a file that is not a sound archive', () => {
  it('is refused as not a zip', async () => {
    expect(await failureOf(list(utf8('{}')))).toBe('not-zip');
    expect(await failureOf(list(new Uint8Array(0)))).toBe('not-zip');
  });

  it('is damaged at every length it can be cut to', async () => {
    const zip = await zipOf({ 'film-log.json': utf8('{}'), b: noise(40) });
    for (let length = 4; length < zip.length; length += 1) {
      expect(await failureOf(list(zip.subarray(0, length)))).toBe('damaged');
    }
  });

  it('never throws anything but a ZipError for a flipped byte', async () => {
    const zip = await zipOf({ a: noise(40), b: noise(50) });
    for (let i = 0; i < zip.length; i += 1) {
      const broken = zip.slice();
      broken[i] = (broken[i] ?? 0) ^ 0xff;
      const failure = await failureOf(async () => {
        const source = sourceOf(broken);
        for (const entry of readZipEntries(source)) {
          await extractEntry(source, entry, { write: () => {} });
        }
      });
      expect([
        'none',
        'not-zip',
        'damaged',
        'unsupported',
        'too-large',
      ]).toContain(failure);
    }
  });

  it('is caught by the checksum when a photo changed', async () => {
    const zip = await zipOf({ a: noise(4000) });
    zip[500] = (zip[500] ?? 0) ^ 1;
    expect(await failureOf(extractIt(zip, 'a'))).toBe('damaged');
  });

  it('stops a bomb at the size it declared', async () => {
    const zip = zipSync({ bomb: new Uint8Array(64 * 1024 * 1024) });
    // Claim 1000 bytes in the directory, the size the app checks first.
    const at = zip.length - 22 - 46 - 4;
    new DataView(zip.buffer, zip.byteOffset).setUint32(at + 24, 1000, true);
    let written = 0;
    const sink: ByteSink = { write: (bytes) => void (written += bytes.length) };
    const source = sourceOf(zip);
    const [entry] = readZipEntries(source);
    expect(entry?.size).toBe(1000);
    expect(
      await failureOf(async () => {
        if (entry) await extractEntry(source, entry, sink);
      })
    ).toBe('damaged');
    expect(written).toBeLessThanOrEqual(1000);
  });

  it('is damaged when compressed data is nonsense', async () => {
    const zip = zipSync({ a: deflateSync(noise(5000)) }, { level: 9 });
    zip.fill(0xff, 40, 400);
    expect(await failureOf(extractIt(zip, 'a'))).toBe('damaged');
  });
});

it('stops when canceled', async () => {
  const controller = new AbortController();
  controller.abort();
  const folder = memoryFolder();
  const writer = createZipWriter(folder.create('a.zip'), now);
  await expect(
    writer.add('a', sourceOf(noise(10)), { signal: controller.signal })
  ).rejects.toThrow('Canceled');
});
