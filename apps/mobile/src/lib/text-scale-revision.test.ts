import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTextScaleRevision,
  revisedMinimumFontScale,
  SETTLE_MS,
} from './text-scale-revision';

/** A window whose font scale the test sets. */
function fakeWindow() {
  let scale = 1;
  const listeners = new Set<() => void>();
  return {
    listeners,
    set(next: number) {
      scale = next;
      for (const listener of listeners) listener();
    },
    source: {
      current: () => scale,
      onChange: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
}

describe('createTextScaleRevision', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('goes up at a text size change and once more when it has settled', () => {
    const window = fakeWindow();
    const revision = createTextScaleRevision(window.source);
    const seen: number[] = [];
    revision.subscribe(() => seen.push(revision.get()));
    window.set(3.1);
    expect(seen).toEqual([1]);
    vi.advanceTimersByTime(SETTLE_MS);
    expect(seen).toEqual([1, 2]);
  });

  it('settles once after several changes in a row', () => {
    const window = fakeWindow();
    const revision = createTextScaleRevision(window.source);
    revision.subscribe(() => undefined);
    window.set(1.2);
    window.set(1.4);
    vi.advanceTimersByTime(SETTLE_MS * 3);
    expect(revision.get()).toBe(3);
  });

  it('ignores a window change that keeps the text size', () => {
    const window = fakeWindow();
    const revision = createTextScaleRevision(window.source);
    revision.subscribe(() => undefined);
    window.set(1);
    vi.advanceTimersByTime(SETTLE_MS);
    expect(revision.get()).toBe(0);
  });

  it('listens to the window only while something is shown', () => {
    const window = fakeWindow();
    const revision = createTextScaleRevision(window.source);
    const first = revision.subscribe(() => undefined);
    const second = revision.subscribe(() => undefined);
    expect(window.listeners.size).toBe(1);
    first();
    second();
    expect(window.listeners.size).toBe(0);
  });
});

describe('revisedMinimumFontScale', () => {
  it('changes nothing until the text size does', () => {
    expect(revisedMinimumFontScale(undefined, 0)).toBeUndefined();
    expect(revisedMinimumFontScale(0.7, 0)).toBe(0.7);
  });

  it('gives a new value each time, too close to the old one to see', () => {
    const values = [1, 2, 3].map((r) => revisedMinimumFontScale(0.7, r));
    expect(new Set(values).size).toBe(3);
    for (const value of values) expect(value).toBeCloseTo(0.7, 2);
  });
});
