// CRC-32 as ZIP uses it, eight bytes at a time ("slicing by 8"). Hermes has no
// JIT, and a backup checksums every photo, so this runs about twice as fast
// there as the usual byte loop.

function buildTable(previous: Int32Array, first: Int32Array): Int32Array {
  return previous.map((value) => at(first, value) ^ (value >>> 8));
}

/** The entry for a value's low byte. */
function at(table: Int32Array, value: number): number {
  return table[value & 0xff] ?? 0;
}

const T0 = ((): Int32Array => {
  const first = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    first[n] = c;
  }
  return first;
})();
const T1 = buildTable(T0, T0);
const T2 = buildTable(T1, T0);
const T3 = buildTable(T2, T0);
const T4 = buildTable(T3, T0);
const T5 = buildTable(T4, T0);
const T6 = buildTable(T5, T0);
const T7 = buildTable(T6, T0);

/** The checksum of `bytes`, continuing from `previous` (0 to start). */
export function crc32(bytes: Uint8Array, previous = 0): number {
  let c = ~previous;
  let index = 0;
  // The word view needs 4-byte alignment; file reads start at offset 0.
  if (bytes.byteOffset % 4 === 0) {
    const words = new Int32Array(
      bytes.buffer,
      bytes.byteOffset,
      (bytes.length >> 3) * 2
    );
    for (let w = 0; w < words.length; w += 2) {
      const low = (words[w] ?? 0) ^ c;
      const high = words[w + 1] ?? 0;
      c =
        at(T7, low) ^
        at(T6, low >>> 8) ^
        at(T5, low >>> 16) ^
        at(T4, low >>> 24) ^
        at(T3, high) ^
        at(T2, high >>> 8) ^
        at(T1, high >>> 16) ^
        at(T0, high >>> 24);
    }
    index = words.length * 4;
  }
  for (; index < bytes.length; index += 1) {
    c = at(T0, c ^ (bytes[index] ?? 0)) ^ (c >>> 8);
  }
  return ~c >>> 0;
}
