import { fileURLToPath } from 'node:url';
import { getConfig } from 'expo/config';
import { describe, expect, it } from 'vitest';
import { toBundleShortVersion } from '../../app.config';
import appJson from '../../app.json';
import pkg from '../../package.json';

describe('the config Expo resolves', () => {
  // Expo's own reader, which merges app.config.ts over app.json.
  const { exp } = getConfig(fileURLToPath(new URL('../..', import.meta.url)));

  it('takes the version from package.json, with none left in app.json', () => {
    expect(appJson.expo).not.toHaveProperty('version');
    expect(exp.version).toBe(toBundleShortVersion(pkg.version));
  });

  it('keeps the rest of app.json, with every plugin in order', () => {
    expect(exp).toMatchObject(appJson.expo);
    expect(exp.plugins).toEqual(appJson.expo.plugins);
  });
});

describe('toBundleShortVersion', () => {
  it('keeps an unpadded CalVer as is', () => {
    expect(toBundleShortVersion('2026.10.30')).toBe('2026.10.30');
  });

  it('strips zero padding from months and days', () => {
    expect(toBundleShortVersion('2026.07.03')).toBe('2026.7.3');
  });

  it('accepts one to three parts', () => {
    expect(toBundleShortVersion('2026')).toBe('2026');
    expect(toBundleShortVersion('2026.11')).toBe('2026.11');
  });

  it('trims surrounding whitespace', () => {
    expect(toBundleShortVersion(' 2026.11.2 ')).toBe('2026.11.2');
  });

  it.each([
    '',
    '1.2.3.4',
    '2026.10.30-beta.1',
    '2026..3',
    'v2026.1.1',
    '1.2.x',
    '-1.2',
  ])('rejects %j', (bad) => {
    expect(() => toBundleShortVersion(bad)).toThrow(/Invalid app version/);
  });
});
