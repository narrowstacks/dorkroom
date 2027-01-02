import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANNOUNCE_DEBOUNCE_MS,
  ANNOUNCE_SETTLE_MS,
  createResultAnnouncer,
  normalizeAnnouncement,
} from './result-announcer';

describe('normalizeAnnouncement', () => {
  it('treats empty, blank and missing text as nothing to say', () => {
    expect(normalizeAnnouncement(null)).toBeNull();
    expect(normalizeAnnouncement(undefined)).toBeNull();
    expect(normalizeAnnouncement('')).toBeNull();
    expect(normalizeAnnouncement('   ')).toBeNull();
  });

  it('trims real text', () => {
    expect(normalizeAnnouncement('  New time 5 seconds ')).toBe(
      'New time 5 seconds'
    );
  });
});

describe('createResultAnnouncer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** An announcer on an open, settled screen showing `text`. */
  function opened(text: string | null) {
    const speak = vi.fn<(phrase: string) => void>();
    const announcer = createResultAnnouncer(speak);
    const stop = announcer.start();
    const show = (next: string | null, focused = true, changeKey?: string) =>
      announcer.report({ text: next, focused, changeKey });
    show(text);
    vi.advanceTimersByTime(ANNOUNCE_SETTLE_MS);
    return { speak, show, stop };
  }
  const quiet = () => vi.advanceTimersByTime(ANNOUNCE_DEBOUNCE_MS);

  it('says nothing on mount', () => {
    const { speak } = opened('a');
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('says nothing when saved inputs are restored after the first render', () => {
    const speak = vi.fn<(phrase: string) => void>();
    const announcer = createResultAnnouncer(speak);
    announcer.start();
    announcer.report({ text: 'default', focused: true });
    announcer.report({ text: 'restored', focused: true });
    vi.advanceTimersByTime(ANNOUNCE_SETTLE_MS);
    quiet();
    announcer.report({ text: 'restored', focused: true });
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('speaks a changed result once, when it stops changing', () => {
    const { speak, show } = opened('a');
    show('b');
    vi.advanceTimersByTime(ANNOUNCE_DEBOUNCE_MS - 1);
    show('c');
    vi.advanceTimersByTime(ANNOUNCE_DEBOUNCE_MS - 1);
    expect(speak).not.toHaveBeenCalled();
    quiet();
    show('c');
    quiet();
    expect(speak.mock.calls).toEqual([['c']]);
  });

  it('stays silent when an edit ends where it started', () => {
    const { speak, show } = opened('a');
    show('b');
    show('a');
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('drops a pending phrase when the input becomes invalid', () => {
    const { speak, show } = opened('a');
    show('b');
    show(null);
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('speaks a result that returns after an invalid state', () => {
    const { speak, show } = opened('a');
    show(null);
    quiet();
    show('a');
    quiet();
    expect(speak.mock.calls).toEqual([['a']]);
  });

  it('speaks the first valid result of a screen that opened without one', () => {
    const { speak, show } = opened(null);
    show('a');
    quiet();
    expect(speak.mock.calls).toEqual([['a']]);
  });

  it('is silent while hidden and does not replay the change on return', () => {
    const { speak, show } = opened('a');
    show('b', false);
    quiet();
    show('b');
    quiet();
    expect(speak).not.toHaveBeenCalled();
    show('c');
    quiet();
    expect(speak.mock.calls).toEqual([['c']]);
  });

  it('treats a change that renders together with the return as the baseline', () => {
    const { speak, show } = opened('a');
    show('a', false);
    show('b');
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('drops a pending phrase when the screen is left', () => {
    const { speak, show } = opened('a');
    show('b');
    show('b', false);
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('drops a pending phrase on unmount', () => {
    const { speak, show, stop } = opened('a');
    show('b');
    stop();
    quiet();
    expect(speak).not.toHaveBeenCalled();
  });

  it('with a change key, speaks the phrase only when the key changes', () => {
    const { speak, show } = opened(null);
    show('1 stop', true, 'B1');
    quiet();
    show('2 stops', true, 'B1');
    quiet();
    expect(speak.mock.calls).toEqual([['1 stop']]);
    show('3 stops', true, 'B2');
    quiet();
    expect(speak.mock.calls).toEqual([['1 stop'], ['3 stops']]);
  });
});

// The screens are native code that cannot load under vitest, so the wiring is
// checked in the source.
describe('announcing screens', () => {
  const SRC = fileURLToPath(new URL('..', import.meta.url));
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.tsx'))
    .map((file) => ({ file, source: readFileSync(join(SRC, file), 'utf8') }));
  const announcing = files.filter(({ source }) =>
    source.includes('useAnnounceResult(')
  );

  it('covers every calculator', () => {
    expect(announcing.map(({ file }) => file).toSorted()).toEqual([
      'components/development/timer/countdown.tsx',
      'components/development/volume-mixer.tsx',
      'screens/border-screen.tsx',
      'screens/camera-exposure-screen.tsx',
      'screens/exposure-screen.tsx',
      'screens/home-screen.tsx',
      'screens/lens-screen.tsx',
      'screens/mat-screen.tsx',
      'screens/reciprocity-screen.tsx',
      'screens/resize-screen.tsx',
    ]);
  });

  it('never also uses a live region, which Android would speak twice', () => {
    const shared = files.filter(({ file }) =>
      /components\/(readout|result-card|result-row|result-stat|home\/answer-card)\.tsx$/.test(
        file
      )
    );
    expect(shared).toHaveLength(5);
    for (const { file, source } of [...announcing, ...shared]) {
      expect(source, file).not.toContain('accessibilityLiveRegion=');
    }
  });
});
