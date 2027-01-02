import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Reads the screens' source for slips that no type and no unit test would
 * catch, and that a phone's accessibility check would.
 */

const SRC = join(import.meta.dirname, '..');

interface Source {
  file: string;
  text: string;
}

const sources: Source[] = ['components', 'screens']
  .flatMap((folder) =>
    readdirSync(join(SRC, folder), { recursive: true, encoding: 'utf8' }).map(
      (name) => join(SRC, folder, name)
    )
  )
  .filter((path) => path.endsWith('.tsx') && !path.includes('.test.'))
  .map((path) => ({
    file: relative(SRC, path),
    text: readFileSync(path, 'utf8'),
  }));

/** Every opening JSX tag of a component, props included. */
function openingTags({ text }: Source, name: string): string[] {
  const tags: string[] = [];
  // A tag is followed by a prop or a closing bracket; a type argument is not.
  for (const match of text.matchAll(new RegExp(`<${name}\\s`, 'g'))) {
    let depth = 0;
    let end = match.index;
    for (; end < text.length; end += 1) {
      const char = text[end];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
    }
    tags.push(text.slice(match.index, end + 1));
  }
  return tags;
}

/** `file: start of the tag`, for each tag that breaks a rule. */
function offenders(
  name: string,
  breaks: (tag: string, source: Source) => boolean
): string[] {
  return sources.flatMap((source) =>
    openingTags(source, name)
      .filter((tag) => breaks(tag, source))
      .map((tag) => `${source.file}: ${tag.replace(/\s+/g, ' ').slice(0, 80)}`)
  );
}

/** Lines of any source that match, as `file: line`. */
function linesMatching(pattern: RegExp): string[] {
  return sources.flatMap(({ file, text }) =>
    text
      .split('\n')
      .filter((line) => pattern.test(line))
      .map((line) => `${file}: ${line.trim()}`)
  );
}

/** Rows whose Link gives them role, label and action on iOS. Each has its own
 * tests (`tool-tile.test.ts`, `frame-row-a11y.test.ts`). */
const LINK_TRIGGERS = [
  'components/hub/tool-tile.tsx',
  'components/film-log/frame-row.tsx',
];

describe('controls', () => {
  it('finds the source', () => {
    expect(
      sources.flatMap((source) => openingTags(source, 'Pressable')).length
    ).toBeGreaterThan(50);
  });

  it('every Pressable has a role, or is hidden from readers by name', () => {
    expect(
      offenders(
        'Pressable',
        (tag, { file }) =>
          !tag.includes('accessibilityRole=') &&
          !(
            tag.includes('accessible={false}') &&
            tag.includes('importantForAccessibility=')
          ) &&
          !LINK_TRIGGERS.includes(file)
      )
    ).toEqual([]);
  });

  it('no text is a button by itself: it has no size of its own', () => {
    expect(offenders('Text', (tag) => /\sonPress=/.test(tag))).toEqual([]);
  });

  it('sizes targets with the touch token, not with rem classes', () => {
    // NativeWind's rem is 14, so min-h-11 is 38.5 points.
    expect(
      offenders('Pressable', (tag) =>
        /\b(min-)?[hw]-(8|9|10|11|12)\b|\bsize-(8|9|10|11|12)\b/.test(tag)
      )
    ).toEqual([]);
    expect(linesMatching(/\bmin-[hw]-1[12]\b/)).toEqual([]);
  });

  it('every input has a spoken name', () => {
    expect(
      offenders('TextInput', (tag) => !tag.includes('accessibilityLabel='))
    ).toEqual([]);
  });

  it('a custom double tap works on TalkBack too', () => {
    // `onAccessibilityTap` exists on iOS only. `activateProps` adds the action
    // Android needs; a file that sets the tap itself needs an Android twin.
    const own = sources.filter(
      ({ file, text }) =>
        /onAccessibilityTap=/.test(text) &&
        !existsSync(join(SRC, file.replace(/\.tsx$/, '.android.tsx')))
    );
    expect(own.map(({ file }) => file)).toEqual([]);
    const android = readFileSync(
      join(SRC, 'components/accessibility-activate.android.ts'),
      'utf8'
    );
    expect(android).toContain("name: 'activate'");
  });
});

describe('modals', () => {
  const modals = sources.filter(
    (source) => openingTags(source, 'Modal').length > 0
  );

  it('finds them', () => {
    expect(modals.length).toBeGreaterThanOrEqual(5);
  });

  it.each(modals)('$file keeps focus in and lets a reader out', ({ text }) => {
    // Android's Back arrives as onRequestClose, the VoiceOver scrub as escape.
    expect(text).toContain('onRequestClose=');
    expect(text).toContain('accessibilityViewIsModal');
    expect(text).toContain('onAccessibilityEscape=');
  });
});

describe('colours', () => {
  it('writes no grey or rose by hand', () => {
    // `INK`, the ink classes and `text-danger` are contrast-tested and turn
    // red under safelight.
    expect(
      linesMatching(/#71717a|#a1a1aa|#fb7185|text-(rose|zinc|gray|neutral)-\d/i)
    ).toEqual([]);
  });
});
