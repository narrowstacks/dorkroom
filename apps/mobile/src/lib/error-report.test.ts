import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  errorReportText,
  errorReportUrl,
  scrubErrorText,
} from './error-report';

const withStack = (message: string, stack: string): Error => {
  const error = new TypeError(message);
  error.stack = stack;
  return error;
};

describe('scrubErrorText', () => {
  it('keeps the names the engine gives for code', () => {
    const text = "Cannot read property 'rollId' of undefined";
    expect(scrubErrorText(text)).toBe(text);
    expect(scrubErrorText("Property 'foo' doesn't exist")).toContain("'foo'");
  });

  it('drops quoted values, links, paths and long numbers', () => {
    const scrubbed = scrubErrorText(
      'Bad note "Anna at the lake" in file:///var/mobile/AB12/film-log/x.jpg near 51.50735, -0.12776 at 1767340800000, /data/user/0/app/files'
    );
    for (const secret of [
      'Anna',
      'lake',
      'film-log',
      'AB12',
      '51.5',
      '0.127',
      '17673',
      '/data',
    ]) {
      expect(scrubbed).not.toContain(secret);
    }
    expect(scrubbed).toContain('Bad note');
  });

  it('does not keep a quoted sentence because a property came before it', () => {
    expect(scrubErrorText("property 'Trip to Rome'")).not.toContain('Rome');
  });
});

describe('errorReportText', () => {
  it('lists the top functions without their file paths', () => {
    const text = errorReportText(
      withStack(
        'x is not a function',
        'TypeError: x is not a function\n    at RollDetail (address at /private/var/UUID/main.jsbundle:1:90210)\n    at renderWithHooks (address at /private/var/UUID/main.jsbundle:1:4)'
      )
    );
    expect(text).toBe(
      'TypeError: x is not a function\nat RollDetail 1:90210\nat renderWithHooks 1:4'
    );
  });
});

describe('errorReportUrl', () => {
  const url = new URL(
    errorReportUrl({
      error: withStack('x & y = #1', ''),
      appVersion: '2026.10.30',
      system: 'iOS 26.1',
    })
  );

  it('fills in the error, version and system', () => {
    expect(url.searchParams.get('actual-behavior')).toBe(
      'TypeError: x & y = #1'
    );
    expect(url.searchParams.get('environment')).toBe(
      'Dorkroom app 2026.10.30, iOS 26.1'
    );
  });

  it('uses fields the issue template has', () => {
    const template = readFileSync(
      join(__dirname, '../../../../.github/ISSUE_TEMPLATE/bug_report.yml'),
      'utf8'
    );
    for (const key of url.searchParams.keys()) {
      if (key === 'template' || key === 'title') continue;
      expect(template).toContain(`id: ${key}\n`);
    }
  });

  it('stays short for a very long message', () => {
    const long = errorReportUrl({
      error: withStack('é '.repeat(5000), ''),
      appVersion: undefined,
      system: 'Android 16',
    });
    expect(long.length).toBeLessThan(6000);
  });
});
