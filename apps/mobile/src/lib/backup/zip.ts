// A small ZIP writer and reader that stream through file handles, for the film
// log backup (#533).
//
// Why not a library for the container: a backup can hold hundreds of photos of
// several MB each, and must fit in the memory of a 4 GB phone. Here one chunk
// is in memory at a time, both ways. Photos are JPEG, so they are stored, not
// compressed. fflate is used for one thing: inflating entries of an archive
// that a computer unpacked and compressed again. No native code is involved, so
// the whole format, and every guard below, is tested outside the app.
//
// Guards on reading, because the file can be anything:
// - Nothing is extracted by its entry name. The caller looks entries up by name
//   and chooses the destination itself, so a "../" name cannot reach a path.
// - An entry stops as soon as it yields more bytes than it declares, and the
//   caller checks declared sizes first, so a bomb cannot fill the disk.
// - The central directory has a size cap, and every offset is range-checked.
// - The CRC is checked; a damaged entry is an error, never a silent bad file.
//
// ZIP64 is read and written, for archives over 4 GB.
import { Inflate, strFromU8, strToU8 } from 'fflate';
import { crc32 } from './crc32';
import { repeat } from './in-turn';

/** Random access to a file's bytes. `read` may return fewer at the end. */
export interface ByteSource {
  readonly size: number;
  read(offset: number, length: number): Uint8Array;
}

export interface ByteSink {
  /** Appends at the end. */
  write(bytes: Uint8Array): void;
}

/** A sink that can also rewrite bytes it already holds. */
export interface PatchableSink extends ByteSink {
  /** Overwrites at `offset`; later writes still append at the end. */
  patch(offset: number, bytes: Uint8Array): void;
}

export type ZipFailure = 'not-zip' | 'damaged' | 'unsupported' | 'too-large';

export class ZipError extends Error {
  readonly failure: ZipFailure;
  constructor(failure: ZipFailure, message: string) {
    super(message);
    this.name = 'ZipError';
    this.failure = failure;
  }
}

export interface ZipEntry {
  name: string;
  size: number;
  compressedSize: number;
  method: number;
  crc: number;
  headerOffset: number;
}

export interface StreamOptions {
  signal?: AbortSignal;
  /** Called after each chunk with the bytes it held. */
  onBytes?: (count: number) => void;
  /** Lets the app draw between chunks. Tests leave it out. */
  pause?: () => Promise<void>;
}

const CHUNK = 1024 * 1024;
/** Inflate reads this much at a time: deflate expands at most 1032 times, so
 * one step makes at most 16 MB, whatever the archive claims. */
const INFLATE_CHUNK = 16 * 1024;
const MAX_DIRECTORY = 32 * 1024 * 1024;
const MAX_ENTRIES = 200_000;

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const END64 = 0x06064b50;
const END64_LOCATOR = 0x07064b50;
const U32_MAX = 0xffffffff;
const U16_MAX = 0xffff;
const STORED = 0;
const DEFLATED = 8;
/** General purpose bit 11: the name is UTF-8. */
const UTF8_FLAG = 0x0800;
const ENCRYPTED_FLAG = 0x0001;

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return;
  const error = new Error('Canceled');
  error.name = 'AbortError';
  throw error;
}

export const isAbort = (error: unknown): error is Error =>
  error instanceof Error && error.name === 'AbortError';

// --- Writing ---------------------------------------------------------------

/** Builds little-endian records. */
class Fields {
  private readonly bytes: number[] = [];
  u16(value: number): this {
    this.bytes.push(value & 0xff, (value >>> 8) & 0xff);
    return this;
  }
  u32(value: number): this {
    return this.u16(value & 0xffff).u16(Math.floor(value / 0x10000) & 0xffff);
  }
  u64(value: number): this {
    return this.u32(value % 0x100000000).u32(Math.floor(value / 0x100000000));
  }
  raw(bytes: Uint8Array): this {
    for (const byte of bytes) this.bytes.push(byte);
    return this;
  }
  done(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

interface DosDateTime {
  time: number;
  day: number;
}

function dosDateTime(date: Date): DosDateTime {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      (date.getSeconds() >> 1),
    day: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

export interface ZipWriter {
  /** Stores `source` under `name`. Resolves with the bytes stored. */
  add(
    name: string,
    source: ByteSource,
    options?: StreamOptions
  ): Promise<number>;
  /** Writes the directory. The archive is not readable before this. */
  finish(): void;
}

export function createZipWriter(sink: PatchableSink, now: Date): ZipWriter {
  const { time, day } = dosDateTime(now);
  const entries: ZipEntry[] = [];
  let position = 0;
  const write = (bytes: Uint8Array): void => {
    sink.write(bytes);
    position += bytes.length;
  };

  return {
    async add(name, source, { signal, onBytes, pause } = {}) {
      const nameBytes = strToU8(name);
      const headerOffset = position;
      // The checksum and size are written back once the data has been read.
      write(
        new Fields()
          .u32(LOCAL)
          .u16(20)
          .u16(UTF8_FLAG)
          .u16(STORED)
          .u16(time)
          .u16(day)
          .u32(0)
          .u32(0)
          .u32(0)
          .u16(nameBytes.length)
          .u16(0)
          .raw(nameBytes)
          .done()
      );
      let crc = 0;
      let size = 0;
      await repeat(() => {
        throwIfAborted(signal);
        const chunk = source.read(size, CHUNK);
        if (chunk.length === 0) return false;
        crc = crc32(chunk, crc);
        write(chunk);
        size += chunk.length;
        if (size >= U32_MAX) {
          throw new ZipError('too-large', 'A file over 4 GB cannot be added');
        }
        onBytes?.(chunk.length);
        return true;
      }, pause);
      if (size < source.size) {
        throw new ZipError('damaged', 'A file ended early while being read');
      }
      sink.patch(
        headerOffset + 14,
        new Fields().u32(crc).u32(size).u32(size).done()
      );
      entries.push({
        name,
        size,
        compressedSize: size,
        method: STORED,
        crc,
        headerOffset,
      });
      return size;
    },

    finish() {
      const directoryOffset = position;
      for (const entry of entries) {
        const nameBytes = strToU8(entry.name);
        const far = entry.headerOffset >= U32_MAX;
        const extra = far
          ? new Fields().u16(1).u16(8).u64(entry.headerOffset).done()
          : new Uint8Array(0);
        const version = far ? 45 : 20;
        write(
          new Fields()
            .u32(CENTRAL)
            .u16(version)
            .u16(version)
            .u16(UTF8_FLAG)
            .u16(STORED)
            .u16(time)
            .u16(day)
            .u32(entry.crc)
            .u32(entry.size)
            .u32(entry.size)
            .u16(nameBytes.length)
            .u16(extra.length)
            .u16(0)
            .u16(0)
            .u16(0)
            .u32(0)
            .u32(far ? U32_MAX : entry.headerOffset)
            .raw(nameBytes)
            .raw(extra)
            .done()
        );
      }
      const directorySize = position - directoryOffset;
      const count = entries.length;
      if (directoryOffset >= U32_MAX || count >= U16_MAX) {
        const end64Offset = position;
        write(
          new Fields()
            .u32(END64)
            .u64(44)
            .u16(45)
            .u16(45)
            .u32(0)
            .u32(0)
            .u64(count)
            .u64(count)
            .u64(directorySize)
            .u64(directoryOffset)
            .u32(END64_LOCATOR)
            .u32(0)
            .u64(end64Offset)
            .u32(1)
            .done()
        );
      }
      write(
        new Fields()
          .u32(END)
          .u16(0)
          .u16(0)
          .u16(Math.min(count, U16_MAX))
          .u16(Math.min(count, U16_MAX))
          .u32(directorySize)
          .u32(Math.min(directoryOffset, U32_MAX))
          .u16(0)
          .done()
      );
    },
  };
}

// --- Reading ---------------------------------------------------------------

const u16 = (b: Uint8Array, i: number): number =>
  (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u32 = (b: Uint8Array, i: number): number =>
  u16(b, i) + u16(b, i + 2) * 0x10000;
/** A size or offset. One past 2^53 loses precision, and then fails the range
 * checks, since no file is that long. */
const u64 = (b: Uint8Array, i: number): number =>
  u32(b, i) + u32(b, i + 4) * 0x100000000;

/** Exactly `length` bytes at `offset`, or a `damaged` error. */
function readExactly(
  source: ByteSource,
  offset: number,
  length: number
): Uint8Array {
  if (offset < 0 || length < 0 || offset + length > source.size) {
    throw new ZipError('damaged', 'The archive points past its own end');
  }
  const bytes = source.read(offset, length);
  if (bytes.length !== length) {
    throw new ZipError('damaged', 'The archive ended early');
  }
  return bytes;
}

interface Directory {
  offset: number;
  size: number;
  count: number;
}

function findDirectory(source: ByteSource): Directory {
  const tailLength = Math.min(source.size, 22 + U16_MAX);
  const tailStart = source.size - tailLength;
  const tail = readExactly(source, tailStart, tailLength);
  let end = tail.length - 22;
  while (end >= 0 && u32(tail, end) !== END) end -= 1;
  if (end < 0) {
    throw new ZipError('damaged', 'The archive has no directory');
  }
  const found = {
    count: u16(tail, end + 10),
    size: u32(tail, end + 12),
    offset: u32(tail, end + 16),
  };
  const isZip64 =
    found.count === U16_MAX ||
    found.size === U32_MAX ||
    found.offset === U32_MAX;
  const locatorOffset = tailStart + end - 20;
  if (!isZip64 || locatorOffset < 0) return found;
  const locator = readExactly(source, locatorOffset, 20);
  if (u32(locator, 0) !== END64_LOCATOR) return found;
  const end64 = readExactly(source, u64(locator, 8), 56);
  if (u32(end64, 0) !== END64) {
    throw new ZipError('damaged', 'The archive directory is damaged');
  }
  return {
    count: u64(end64, 32),
    size: u64(end64, 40),
    offset: u64(end64, 48),
  };
}

/** Whether the file starts like a ZIP archive, an empty one included. */
export function looksLikeZip(source: ByteSource): boolean {
  if (source.size < 4) return false;
  const signature = u32(source.read(0, 4), 0);
  return signature === LOCAL || signature === END;
}

/** Every file in the archive, in directory order. Throws a `ZipError`. */
export function readZipEntries(source: ByteSource): ZipEntry[] {
  if (!looksLikeZip(source)) {
    throw new ZipError('not-zip', 'Not a ZIP archive');
  }
  const directory = findDirectory(source);
  if (directory.size > MAX_DIRECTORY || directory.count > MAX_ENTRIES) {
    throw new ZipError('too-large', 'The archive lists too many files');
  }
  const bytes = readExactly(source, directory.offset, directory.size);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let n = 0; n < directory.count; n += 1) {
    if (at + 46 > bytes.length || u32(bytes, at) !== CENTRAL) {
      throw new ZipError('damaged', 'The archive directory is damaged');
    }
    const flags = u16(bytes, at + 8);
    const nameEnd = at + 46 + u16(bytes, at + 28);
    const extraEnd = nameEnd + u16(bytes, at + 30);
    const next = extraEnd + u16(bytes, at + 32);
    if (next > bytes.length) {
      throw new ZipError('damaged', 'The archive directory is damaged');
    }
    const entry: ZipEntry = {
      name: strFromU8(bytes.subarray(at + 46, nameEnd)),
      method: (flags & ENCRYPTED_FLAG) === 0 ? u16(bytes, at + 10) : U16_MAX,
      crc: u32(bytes, at + 16),
      compressedSize: u32(bytes, at + 20),
      size: u32(bytes, at + 24),
      headerOffset: u32(bytes, at + 42),
    };
    applyZip64(entry, bytes.subarray(nameEnd, extraEnd));
    if (!entry.name.endsWith('/')) entries.push(entry);
    at = next;
  }
  return entries;
}

/** Replaces the fields a ZIP64 extra record carries, in the fixed order. */
function applyZip64(entry: ZipEntry, extra: Uint8Array): void {
  for (let at = 0; at + 4 <= extra.length; at += 4 + u16(extra, at + 2)) {
    if (u16(extra, at) !== 1) continue;
    const end = Math.min(extra.length, at + 4 + u16(extra, at + 2));
    let field = at + 4;
    const take = (current: number): number => {
      if (current !== U32_MAX || field + 8 > end) return current;
      const value = u64(extra, field);
      field += 8;
      return value;
    };
    entry.size = take(entry.size);
    entry.compressedSize = take(entry.compressedSize);
    entry.headerOffset = take(entry.headerOffset);
    return;
  }
}

/** Streams one entry into `sink`, checking its size and checksum. Throws a
 * `ZipError` (the sink may then hold part of the data) or an abort. */
export async function extractEntry(
  source: ByteSource,
  entry: ZipEntry,
  sink: ByteSink,
  { signal, onBytes, pause }: StreamOptions = {}
): Promise<void> {
  if (entry.method !== STORED && entry.method !== DEFLATED) {
    throw new ZipError('unsupported', 'Encrypted or unknown compression');
  }
  const header = readExactly(source, entry.headerOffset, 30);
  if (u32(header, 0) !== LOCAL) {
    throw new ZipError('damaged', 'A file in the archive is damaged');
  }
  const start = entry.headerOffset + 30 + u16(header, 26) + u16(header, 28);
  let crc = 0;
  let size = 0;
  const receive = (bytes: Uint8Array): void => {
    size += bytes.length;
    if (size > entry.size) {
      throw new ZipError('damaged', 'A file is larger than the archive says');
    }
    crc = crc32(bytes, crc);
    sink.write(bytes);
  };
  const inflate =
    entry.method === DEFLATED ? new Inflate((bytes) => receive(bytes)) : null;
  const step = inflate ? INFLATE_CHUNK : CHUNK;
  let read = 0;
  const perPause = Math.max(1, CHUNK / 4 / step);
  /** Says whether there is more. */
  const receiveNext = (): boolean => {
    if (read >= entry.compressedSize) return false;
    throwIfAborted(signal);
    const length = Math.min(step, entry.compressedSize - read);
    const chunk = readExactly(source, start + read, length);
    read += length;
    if (inflate) {
      try {
        inflate.push(chunk, read === entry.compressedSize);
      } catch (error) {
        if (error instanceof ZipError) throw error;
        throw new ZipError('damaged', 'A file in the archive is damaged');
      }
    } else {
      receive(chunk);
    }
    onBytes?.(length);
    return read < entry.compressedSize;
  };
  await repeat(() => {
    let more = true;
    for (let n = 0; more && n < perPause; n += 1) more = receiveNext();
    return more;
  }, pause);
  if (size !== entry.size || crc !== entry.crc) {
    throw new ZipError('damaged', 'A file in the archive is damaged');
  }
}
