import { describe, expect, it } from 'vitest';
import pkg from '../../../package.json';
import { noticesFor } from './notices';
import data from './notices.json';

/** Installed for the build or for development builds; not in a store build. */
const NOT_SHIPPED = new Set([
  'babel-preset-expo',
  'expo-build-properties',
  'expo-dev-client',
  'react-dom',
  // Listed in package.json, but nothing imports it.
  'react-native-reorderable-list',
]);

const ios = noticesFor('ios');
const android = noticesFor('android');

describe('license notices', () => {
  it('covers every dependency (run scripts/generate-notices.mjs if not)', () => {
    const named = new Set([...ios, ...android].map(({ name }) => name));
    const missing = Object.keys(pkg.dependencies).filter(
      (name) =>
        !name.startsWith('@dorkroom/') &&
        !NOT_SHIPPED.has(name) &&
        !named.has(name)
    );
    expect(missing).toEqual([]);
  });

  it('gives every entry a license and its text', () => {
    for (const { name, license, text } of [...ios, ...android]) {
      expect(license, name).toBeTruthy();
      expect(text?.length, name).toBeGreaterThan(100);
    }
  });

  it('opens with the app’s own license and the store exception', () => {
    for (const [first] of [ios, android]) {
      expect(first?.name).toBe('Dorkroom');
      expect(first?.text).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
      expect(first?.text).toContain('APP STORE DISTRIBUTION EXCEPTION');
    }
  });

  it('holds no outside library under a copyleft license', () => {
    const copyleft = data.libraries
      .filter(({ license }) => /GPL|MPL|EPL|CDDL|SSPL/.test(license))
      .map(({ name }) => name);
    expect(copyleft).toEqual(['Dorkroom']);
  });

  it('names no Android library on iOS, and the other way round', () => {
    expect(ios.map(({ name }) => name).join()).not.toMatch(/Android/);
    expect(android.map(({ name }) => name).join()).not.toMatch(/SDWebImage/);
  });
});
