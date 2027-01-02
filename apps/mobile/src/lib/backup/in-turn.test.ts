import { describe, expect, it } from 'vitest';
import { inTurn, repeat } from './in-turn';

describe('repeat', () => {
  it('pauses between steps, and survives tens of thousands', async () => {
    let steps = 0;
    let pauses = 0;
    await repeat(
      () => ++steps < 50_000,
      async () => {
        pauses += 1;
      }
    );
    expect([steps, pauses]).toEqual([50_000, 49_999]);
  });
});

describe('inTurn', () => {
  it('never runs two at once, and keeps the order', async () => {
    const events: string[] = [];
    await inTurn(['a', 'b'].values(), async (item) => {
      events.push(`start ${item}`);
      await Promise.resolve();
      events.push(`end ${item}`);
    });
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('stops at the first failure', async () => {
    const started: string[] = [];
    await expect(
      inTurn(['a', 'b'].values(), async (item) => {
        started.push(item);
        throw new Error('full');
      })
    ).rejects.toThrow('full');
    expect(started).toEqual(['a']);
  });
});
