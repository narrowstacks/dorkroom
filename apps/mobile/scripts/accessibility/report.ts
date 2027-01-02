/**
 * The plain half of the accessibility audit (`.github/workflows/mobile-screens.yml`):
 * which screens to open, and what the two native audits found.
 *
 *   node report.ts screens base|extra           prints `name<TAB>path<TAB>press`
 *   node report.ts report ios|android <folder>  prints every finding, exits 1 on any
 *
 * Runs on the runner's own Node with no packages installed, so it imports
 * nothing but Node and uses only syntax that Node can strip.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The text sizes each screen is audited at; also the result folders' names. */
export const SIZES = ['default', 'largest'] as const;

export interface AuditScreen {
  name: string;
  path: string;
  /** Label of a control to press once the screen is open, or empty. */
  press: string;
}

export interface Finding {
  size: string;
  screen: string;
  page: string;
  level: string;
  check: string;
  element: string;
  bounds: string;
  detail: string;
}

export interface AuditResults {
  findings: Finding[];
  /** Screens that were audited, with how far down they were scrolled. */
  audited: { size: string; screen: string; pages: string; end: string }[];
  incomplete: { size: string; screen: string; reason: string }[];
}

export interface AllowlistEntry {
  platform: string;
  size: string;
  screen: string;
  check: string;
  element: string;
  reason: string;
}

const contentLines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

/** The screens of the Maestro flow, so the two lists cannot drift apart. */
export function screensFromFlow(yaml: string): AuditScreen[] {
  const pairs = yaml.matchAll(/PATH: '([^']*)'\s+NAME: (\S+)/g);
  return Array.from(pairs, ([, path, name]) => ({ name, path, press: '' }));
}

export function screensFromList(text: string): AuditScreen[] {
  return contentLines(text).map((line) => {
    const [name = '', path = '', press = ''] = line
      .split('|')
      .map((part) => part.trim());
    return { name, path, press };
  });
}

/** Throws on an entry without a reason or that would hide a whole check. */
export function parseAllowlist(text: string): AllowlistEntry[] {
  return contentLines(text).map((line) => {
    const parts = line.split('|').map((part) => part.trim());
    const [platform, size, screen, check, element, ...reason] = parts;
    const entry = {
      platform,
      size,
      screen,
      check,
      element,
      reason: reason.join(' | '),
    };
    if (
      parts.length < 6 ||
      Object.values(entry).some((field) => field === '')
    ) {
      throw new Error(`Allowlist entry needs all six fields: ${line}`);
    }
    if (platform === '*' || check === '*' || element === '*') {
      throw new Error(`Only size and screen may be *: ${line}`);
    }
    return entry;
  });
}

/** Reads one `results.tsv`, as written by AuditTests.swift and AuditInstrumentation.java. */
export function parseResults(size: string, tsv: string): AuditResults {
  const results: AuditResults = { findings: [], audited: [], incomplete: [] };
  for (const line of tsv.split('\n')) {
    if (line === '') continue;
    const [kind, screen = '', ...rest] = line.split('\t');
    if (kind === 'issue') {
      const [page = '', level = '', check = ''] = rest;
      const [, , , element = '', bounds = '', detail = ''] = rest;
      results.findings.push({
        size,
        screen,
        page,
        level,
        check,
        element,
        bounds,
        detail,
      });
    } else if (kind === 'screen') {
      const [pages = '', end = ''] = rest;
      results.audited.push({ size, screen, pages, end });
    } else {
      // Anything else, a cut-off line included, means the audit is not whole.
      const reason =
        kind === 'incomplete' ? rest.join(' ') : `unreadable line: ${line}`;
      results.incomplete.push({ size, screen, reason });
    }
  }
  return results;
}

const allows = (platform: string, entry: AllowlistEntry, finding: Finding) =>
  entry.platform === platform &&
  (entry.size === '*' || entry.size === finding.size) &&
  (entry.screen === '*' || entry.screen === finding.screen) &&
  entry.check === finding.check &&
  finding.element.includes(entry.element);

/**
 * A line of text cut off by the edge of a list, where the picture holds no ink
 * to measure, or only a few pixels of the field's border. The same
 * text is measured on the screenful that shows it whole.
 */
const hasNoInk = ({ check, detail, bounds }: Finding) =>
  check === 'TextContrastCheck' &&
  detail.includes('only partially visible') &&
  (Number(/contrast ratio is (\d+\.\d+)/.exec(detail)?.[1]) < 1.1 ||
    Number(/ x (\d+) dp\]/.exec(bounds)?.[1]) <= 4);

export interface AuditReport {
  lines: string[];
  failed: boolean;
  /** Parts to show: those with an open finding, and the first of an incomplete audit. */
  show: { size: string; screen: string; page: number }[];
}

export function buildReport(
  platform: string,
  expected: string[],
  results: AuditResults,
  allowlist: AllowlistEntry[]
): AuditReport {
  const lines: string[] = [];
  const show: AuditReport['show'] = [];
  const used = new Set<AllowlistEntry>();
  const totals = { open: 0, allowed: 0, notes: 0, incomplete: 0 };

  for (const size of SIZES) {
    for (const screen of expected) {
      const here = { size, screen };
      const isHere = (item: { size: string; screen: string }) =>
        item.size === size && item.screen === screen;
      const count = { open: 0, allowed: 0, notes: 0 };
      const pages = new Set<number>();
      for (const finding of results.findings.filter(isHere)) {
        const entry = allowlist.find((e) => allows(platform, e, finding));
        let word = 'issue';
        if (finding.level === 'INFO' || hasNoInk(finding)) {
          word = 'note';
          count.notes += 1;
        } else if (entry) {
          word = 'allowed';
          used.add(entry);
          count.allowed += 1;
        } else {
          count.open += 1;
          pages.add(Number(finding.page));
        }
        lines.push(
          [
            `A11Y ${word}`,
            platform,
            size,
            screen,
            `${finding.check} (${finding.level})`,
            finding.element,
            finding.bounds,
            `part ${finding.page}: ${finding.detail}`,
          ].join(' | ')
        );
      }
      const reasons = results.incomplete
        .filter(isHere)
        .map((item) => item.reason);
      const audited = results.audited.find(isHere);
      if (!audited && reasons.length === 0) reasons.push('never audited');
      for (const reason of reasons) {
        lines.push(
          ['A11Y incomplete', platform, size, screen, reason].join(' | ')
        );
      }
      totals.open += count.open;
      totals.allowed += count.allowed;
      totals.notes += count.notes;
      totals.incomplete += reasons.length;
      if (reasons.length > 0) pages.add(1);
      for (const page of pages) show.push({ ...here, page });
      const extent = audited
        ? `${audited.pages} part(s), ${audited.end}`
        : 'not audited';
      lines.push(
        `A11Y count | ${platform} | ${size} | ${screen} | issues ${count.open}, allowed ${count.allowed}, notes ${count.notes} | ${extent}`
      );
    }
  }
  for (const entry of allowlist) {
    if (entry.platform === platform && !used.has(entry)) {
      lines.push(
        `A11Y unused allowlist entry | ${entry.screen} | ${entry.check} | ${entry.element}`
      );
    }
  }
  lines.push(
    `A11Y total | ${platform} | ${expected.length} screens at ${SIZES.length} text sizes | issues ${totals.open}, allowed ${totals.allowed}, notes ${totals.notes}, incomplete ${totals.incomplete}`
  );
  return { lines, failed: totals.open > 0 || totals.incomplete > 0, show };
}

const mobileRoot = fileURLToPath(new URL('../..', import.meta.url));
const auditFile = (name: string) =>
  readFileSync(join(mobileRoot, 'scripts/accessibility', name), 'utf8');

export const baseScreens = (): AuditScreen[] =>
  screensFromFlow(
    readFileSync(join(mobileRoot, '.maestro/flows/every-screen.yaml'), 'utf8')
  );
export const extraScreens = (): AuditScreen[] =>
  screensFromList(auditFile('extra-screens.txt'));

function report(platform: string, folder: string): boolean {
  const results: AuditResults = { findings: [], audited: [], incomplete: [] };
  for (const size of SIZES) {
    const file = join(folder, size, 'results.tsv');
    // A missing file leaves every screen of that size "never audited".
    if (!existsSync(file)) continue;
    const part = parseResults(size, readFileSync(file, 'utf8'));
    results.findings.push(...part.findings);
    results.audited.push(...part.audited);
    results.incomplete.push(...part.incomplete);
  }
  const { lines, failed, show } = buildReport(
    platform,
    [...baseScreens(), ...extraScreens()].map((screen) => screen.name),
    results,
    parseAllowlist(auditFile('allowlist.txt'))
  );
  console.log(lines.join('\n'));
  mkdirSync(join(folder, 'failing'), { recursive: true });
  writeFileSync(join(folder, 'report.txt'), `${lines.join('\n')}\n`);
  for (const { size, screen, page } of show) {
    const image = join(folder, size, `${screen}-p${page}.png`);
    if (existsSync(image)) {
      copyFileSync(
        image,
        join(folder, 'failing', `${platform}-${size}-${screen}-p${page}.png`)
      );
    }
  }
  return failed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, first = '', folder = ''] = process.argv.slice(2);
  if (command === 'screens') {
    const screens = first === 'extra' ? extraScreens() : baseScreens();
    for (const { name, path, press } of screens) {
      console.log([name, path, press].join('\t'));
    }
  } else if (command === 'report' && folder !== '') {
    if (report(first, folder)) process.exitCode = 1;
  } else {
    throw new Error(
      'Usage: report.ts screens base|extra, or report.ts report ios|android <folder>'
    );
  }
}
