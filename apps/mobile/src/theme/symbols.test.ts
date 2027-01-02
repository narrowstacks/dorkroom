import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SYMBOLS } from './symbols';

// The glyph table ships inside expo-symbols but is not exported, so the code
// points here are checked against the installed copy: a library update that
// moves one fails this rather than drawing the wrong picture on Android.
const entry = createRequire(import.meta.url).resolve('expo-symbols');

function installedGlyphs(): Map<string, number> {
  const table: object = JSON.parse(
    readFileSync(join(dirname(entry), 'android/symbols.json'), 'utf8')
  );
  return new Map(Object.entries(table));
}

describe('SYMBOLS', () => {
  const glyphs = installedGlyphs();

  it.each(Object.entries(SYMBOLS))(
    'draws %s with the glyph of its Material twin',
    (_name, symbol) => {
      expect(glyphs.get(symbol.md)).toBe(symbol.glyph);
    }
  );
});
