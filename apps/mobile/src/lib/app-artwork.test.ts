// The store rejects a marketing icon with transparency, and a launch screen in
// any colour but the app's own backdrop flashes when the app takes over.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BACKDROP_COLOR } from '@/theme/backdrop';

const ROOT = join(__dirname, '..', '..');

interface AppConfig {
  expo: {
    icon: string;
    backgroundColor: string;
    ios: { icon: { light: string; dark: string; tinted: string } };
    android: {
      adaptiveIcon: {
        foregroundImage: string;
        backgroundImage: string;
        monochromeImage: string;
      };
    };
    plugins: Array<string | [string, { backgroundColor?: string }]>;
  };
}

const { expo }: AppConfig = JSON.parse(
  readFileSync(join(ROOT, 'app.json'), 'utf8')
);

/** Size and whether there is an alpha channel, from a PNG's IHDR chunk. */
function readPng(path: string) {
  const bytes = readFileSync(join(ROOT, path));
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  const colorType = bytes[25];
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    alpha: colorType === 4 || colorType === 6,
  };
}

describe('app artwork', () => {
  it.each(Object.values(expo.ios.icon).concat(expo.icon))(
    '%s is an opaque 1024 px square',
    (path) => {
      expect(readPng(path)).toEqual({
        width: 1024,
        height: 1024,
        alpha: false,
      });
    }
  );

  it('has all three Android adaptive layers', () => {
    const { adaptiveIcon } = expo.android;
    expect(readPng(adaptiveIcon.foregroundImage).alpha).toBe(true);
    expect(readPng(adaptiveIcon.monochromeImage).alpha).toBe(true);
    expect(readPng(adaptiveIcon.backgroundImage).alpha).toBe(false);
  });

  it('launches on the same colour as the first screen', () => {
    const splash = expo.plugins.find(
      (p) => Array.isArray(p) && p[0] === 'expo-splash-screen'
    );
    expect(splash?.[1]).toMatchObject({ backgroundColor: BACKDROP_COLOR });
    expect(expo.backgroundColor).toBe(BACKDROP_COLOR);
  });

  it('has Play Store artwork at the sizes the store asks for', () => {
    expect(readPng('store/play/icon.png')).toMatchObject({
      width: 512,
      height: 512,
    });
    expect(readPng('store/play/feature-graphic.png')).toEqual({
      width: 1024,
      height: 500,
      alpha: false,
    });
  });
});
