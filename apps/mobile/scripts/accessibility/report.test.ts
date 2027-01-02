import { describe, expect, it } from 'vitest';
import {
  baseScreens,
  buildReport,
  extraScreens,
  parseAllowlist,
  parseResults,
  screensFromFlow,
} from './report';

const row = (...cells: string[]) => cells.join('\t');
const issue = (screen: string, level = 'ERROR') =>
  row(
    'issue',
    screen,
    '1',
    level,
    'contrast',
    '"Save" (button)',
    '[0,0,9,9]',
    'low'
  );
const screen = (name: string) => row('screen', name, '2', 'to the end');

/** A full run of one screen, with the given lines at the default size. */
function run(lines: string[], allowlist = '') {
  const small = parseResults('default', lines.join('\n'));
  const large = parseResults('largest', screen('a'));
  return buildReport(
    'ios',
    ['a'],
    {
      findings: [...small.findings, ...large.findings],
      audited: [...small.audited, ...large.audited],
      incomplete: [...small.incomplete, ...large.incomplete],
    },
    parseAllowlist(allowlist)
  );
}

describe('the screen list', () => {
  it('reads names and paths from the Maestro flow', () => {
    const yaml = "- runFlow:\n    env:\n      PATH: ''\n      NAME: 01-home\n";
    expect(screensFromFlow(yaml)).toEqual([
      { name: '01-home', path: '', press: '' },
    ]);
  });

  it('finds every screen of the real flow, and no name twice', () => {
    const names = [...baseScreens(), ...extraScreens()].map((s) => s.name);
    expect(names).toContain('01-home');
    expect(names).toContain('24-not-found');
    expect(names).toContain('26-roll-detail');
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('the report', () => {
  it('passes when every screen was audited and nothing was found', () => {
    expect(run([screen('a')]).failed).toBe(false);
  });

  it('fails on an error and on a warning, and prints the element', () => {
    for (const level of ['ERROR', 'WARNING']) {
      const report = run([issue('a', level), screen('a')]);
      expect(report.failed).toBe(true);
      expect(report.lines[0]).toBe(
        `A11Y issue | ios | default | a | contrast (${level}) | "Save" (button) | [0,0,9,9] | part 1: low`
      );
      expect(report.show).toEqual([{ size: 'default', screen: 'a', page: 1 }]);
    }
  });

  it('prints a note without failing', () => {
    const report = run([issue('a', 'INFO'), screen('a')]);
    expect(report.failed).toBe(false);
    expect(report.lines[0]).toContain('A11Y note');
  });

  it('passes over a cut-off line with nothing to measure, and only that', () => {
    const contrast = (ratio: string, note: string) =>
      row(
        'issue',
        'a',
        '2',
        'WARNING',
        'TextContrastCheck',
        '"Ratio" (text)',
        '[0,0,9,1]',
        `The item's text contrast ratio is ${ratio}. ${note}`
      );
    const cut = 'This item may be only partially visible within a list.';
    const failed = (ratio: string, note: string) =>
      run([contrast(ratio, note), screen('a')]).failed;
    expect(failed('1.01', cut)).toBe(false);
    expect(failed('1.01', '')).toBe(true);
    expect(failed('3.20', cut)).toBe(true);
  });

  it('fails when a screen was never reached, was cut short or is unreadable', () => {
    expect(run([]).failed).toBe(true);
    expect(run([row('incomplete', 'a', 'crashed'), screen('a')]).failed).toBe(
      true
    );
    expect(parseResults('default', 'iss').incomplete).toHaveLength(1);
  });

  it('lets an allowlist entry through for its own element only', () => {
    const lines = [issue('a'), screen('a')];
    const entry = (element: string) =>
      `ios | * | a | contrast | ${element} | tool misreads glass`;
    expect(run(lines, entry('"Save"')).failed).toBe(false);
    const other = run(lines, entry('"Cancel"'));
    expect(other.failed).toBe(true);
    expect(other.lines.join('\n')).toContain('unused allowlist entry');
  });
});

describe('the allowlist', () => {
  it('needs a reason and never hides a whole check', () => {
    expect(() => parseAllowlist('ios | * | a | contrast | Save')).toThrow();
    expect(() => parseAllowlist('ios | * | a | contrast | Save | ')).toThrow();
    expect(() => parseAllowlist('ios | * | * | contrast | * | no')).toThrow();
  });
});
