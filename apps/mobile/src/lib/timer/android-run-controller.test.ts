// The controller against a stand-in that keeps a run by the native module's
// rules: a revision that goes up with each change, and refusal of a push made
// against an older one (TimerRunner.kt).
import { describe, expect, it } from 'vitest';
import type { AndroidRunPlan, AndroidStoredRun } from './android-run';
import {
  type AndroidTimerNative,
  createAndroidRunController,
} from './android-run-controller';
import { createTimerStore } from './timer-store';
import type { TimerStage } from './types';

const T0 = 1_800_000_000_000;

const stage = (name: string, durationSeconds: number): TimerStage => ({
  id: name,
  kind: 'custom',
  name,
  durationSeconds,
  temperatureF: null,
  agitation: null,
  agitationPattern: null,
});
const STAGES = [stage('Develop', 60), stage('Stop', 30), stage('Fix', 60)];

class FakeAndroid implements AndroidTimerNative {
  rev = 0;
  run: AndroidStoredRun | undefined;
  pushes = 0;
  finishes = 0;
  clears = 0;

  constructor(private readonly now: () => number) {}

  private reply(accepted: boolean): string {
    const run = this.run && {
      ...this.run,
      positionMs: this.position(),
      asOfMs: this.now(),
    };
    return JSON.stringify({ rev: this.rev, accepted, run });
  }

  private position(): number {
    if (this.run === undefined) return 0;
    const { status, positionMs, asOfMs } = this.run;
    return status === 'running' ? positionMs + this.now() - asOfMs : positionMs;
  }

  /** A notification button. */
  press(change: Partial<AndroidStoredRun>): void {
    if (this.run === undefined) return;
    this.run = {
      ...this.run,
      positionMs: this.position(),
      asOfMs: this.now(),
      ...change,
    };
    this.rev += 1;
  }

  getTimer(): string {
    return this.reply(true);
  }

  pushTimer(text: string, baseRev: number): string {
    if (baseRev !== this.rev) return this.reply(false);
    const plan: AndroidRunPlan = JSON.parse(text);
    this.run = { ...plan, finishedAtMs: 0 };
    this.rev += 1;
    this.pushes += 1;
    return this.reply(true);
  }

  finishTimer(baseRev: number): string {
    if (baseRev !== this.rev) return this.reply(false);
    this.press({ status: 'completed', finishedAtMs: this.now() });
    this.finishes += 1;
    return this.reply(true);
  }

  clearTimer(baseRev: number): string {
    if (baseRev !== this.rev) return this.reply(false);
    this.run = undefined;
    this.rev += 1;
    this.clears += 1;
    return this.reply(true);
  }
}

function setUp() {
  const clock = { now: T0, active: true };
  const now = () => clock.now;
  const android = new FakeAndroid(now);
  /** A new process: an empty store over the same phone. */
  const launch = () => {
    const store = createTimerStore(STAGES, 'default', now);
    const controller = createAndroidRunController({
      native: android,
      store,
      titleOf: () => null,
      isActive: () => clock.active,
      now,
    });
    controller.restore();
    return { store, controller };
  };
  return { clock, android, launch };
}

describe('createAndroidRunController', () => {
  it('sends a run once, then only its changes', () => {
    const { clock, android, launch } = setUp();
    const { store, controller } = launch();
    controller.sync();
    expect(android.run).toBeUndefined();
    store.dispatch({ type: 'START' });
    controller.sync();
    for (let i = 0; i < 300; i += 1) {
      clock.now += 250;
      store.sync();
      controller.sync();
    }
    expect(android.pushes).toBe(1);
    store.dispatch({ type: 'PAUSE' });
    controller.sync();
    expect(android.pushes).toBe(2);
    expect(android.run).toMatchObject({ status: 'paused', positionMs: 75_000 });
    store.dispatch({ type: 'RESET' });
    controller.sync();
    controller.sync();
    expect(android.run).toBeUndefined();
    expect(android.clears).toBe(1);
  });

  it('takes over a press made while JavaScript was suspended', () => {
    const { clock, android, launch } = setUp();
    const { store, controller } = launch();
    store.dispatch({ type: 'START' });
    controller.sync();
    clock.now += 20_000;
    android.press({ status: 'paused' });
    clock.now += 600_000;
    controller.catchUp();
    expect(store.getSnapshot().timer).toMatchObject({
      status: 'paused',
      currentStageIndex: 0,
      remainingSeconds: 40,
    });
    controller.sync();
    expect(android.pushes).toBe(1);
  });

  it('never overwrites a press it had not heard of', () => {
    const { clock, android, launch } = setUp();
    const { store, controller } = launch();
    store.dispatch({ type: 'START' });
    controller.sync();
    clock.now += 20_000;
    android.press({ status: 'paused' });
    store.dispatch({ type: 'NEXT_STAGE' });
    controller.sync();
    expect(android.run?.status).toBe('paused');
    expect(store.getSnapshot().timer).toMatchObject({
      status: 'paused',
      currentStageIndex: 0,
    });
  });

  it('picks a run up after the process was killed', () => {
    const { clock, android, launch } = setUp();
    const first = launch();
    first.store.setSelectedPresetId('mine');
    first.store.dispatch({ type: 'START' });
    first.controller.sync();
    clock.now += 70_000;
    const second = launch();
    expect(second.store.getSnapshot()).toMatchObject({
      selectedPresetId: 'mine',
      timer: { status: 'running', currentStageIndex: 1, remainingSeconds: 20 },
    });
    second.controller.sync();
    expect(android.pushes).toBe(1);
    expect(android.clears).toBe(0);
  });

  it('shows a run that finished lately, and drops an old one', () => {
    const { clock, android, launch } = setUp();
    const first = launch();
    first.store.dispatch({ type: 'START' });
    first.controller.sync();
    clock.now += 150_000;
    android.press({ status: 'completed', finishedAtMs: clock.now });
    clock.now += 60_000;
    expect(launch().store.getSnapshot().timer.status).toBe('completed');
    clock.now += 60 * 60_000;
    expect(launch().store.getSnapshot().timer.status).toBe('idle');
    expect(android.run).toBeUndefined();
  });

  it('leaves the end to the alarm unless the app is in front', () => {
    const { clock, android, launch } = setUp();
    const { store, controller } = launch();
    store.dispatch({ type: 'START' });
    controller.sync();
    clock.active = false;
    clock.now += 151_000;
    store.sync();
    controller.sync();
    expect(store.getSnapshot().timer.status).toBe('completed');
    expect(android.finishes).toBe(0);
    clock.active = true;
    controller.sync();
    controller.sync();
    expect(android.finishes).toBe(1);
  });

  it('drops a stored run it cannot read', () => {
    const { android, launch } = setUp();
    const first = launch();
    first.store.dispatch({ type: 'START' });
    first.controller.sync();
    android.press({ restore: 'nonsense' });
    expect(launch().store.getSnapshot().timer.status).toBe('idle');
    expect(android.run).toBeUndefined();
  });
});
