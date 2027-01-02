import { describe, expect, it } from 'vitest';
import type { AgitationPattern } from './agitation';
import {
  type AndroidRunPlan,
  androidRunPlanChanged,
  type AndroidStoredRun,
  buildAndroidRunPlan,
  parseAndroidTimerReply,
  restoreAndroidRun,
} from './android-run';
import { createTimerState, projectState, timerReducer } from './engine';
import { DEFAULT_BW_PRESET } from './presets';
import type { TimerStage, TimerState } from './types';

const T0 = 1_800_000_000_000;

const stage = (
  name: string,
  durationSeconds: number,
  agitationPattern: AgitationPattern | null = null
): TimerStage => ({
  id: name,
  kind: 'custom',
  name,
  durationSeconds,
  temperatureF: null,
  agitation: null,
  agitationPattern,
});

const STAGES = [stage('Develop', 90), stage('Blank', 0), stage('Fix', 60)];

const running = (stages: TimerStage[] = STAGES): TimerState => ({
  ...createTimerState(stages),
  status: 'running',
});

function plan(
  timer: TimerState,
  asOfMs: number = T0,
  title: string | null = 'HP5'
): AndroidRunPlan {
  const built = buildAndroidRunPlan({
    timer,
    asOfMs,
    runId: 'run',
    title,
    presetId: 'p1',
  });
  if (built === null) throw new Error('no plan');
  return built;
}

const stored = (
  from: AndroidRunPlan,
  change: Partial<AndroidStoredRun> = {}
): AndroidStoredRun => ({
  runId: from.runId,
  status: from.status,
  positionMs: from.positionMs,
  asOfMs: from.asOfMs,
  finishedAtMs: 0,
  restore: from.restore,
  ...change,
});

describe('buildAndroidRunPlan', () => {
  it('lays the stages and the position out from the start of the run', () => {
    const timer = projectState(running(), T0, T0 + 100_000);
    const built = plan(timer, T0 + 100_000);
    expect(built.positionMs).toBe(100_000);
    expect(built.stages).toEqual([
      { name: 'Develop', startMs: 0, endMs: 90_000, note: null },
      { name: 'Blank', startMs: 90_000, endMs: 90_000, note: null },
      { name: 'Fix', startMs: 90_000, endMs: 150_000, note: null },
    ]);
  });

  it('carries every cue of the run, whatever the position', () => {
    const early = plan(running());
    const late = plan(projectState(running(), T0, T0 + 140_000), T0 + 140_000);
    expect(late.cues).toEqual(early.cues);
    expect(early.cues.at(-1)).toEqual({
      atMs: 150_000,
      kind: 'stage',
      title: 'Process complete',
      body: 'Fix finished',
    });
  });

  it('is not held to the 64 alerts iOS allows', () => {
    const [develop] = DEFAULT_BW_PRESET.stages;
    const pattern = develop.agitationPattern;
    expect(pattern).not.toBeNull();
    const long = stage('Develop', 3 * 60 * 60, pattern);
    expect(plan(running([long])).cues.length).toBeGreaterThan(64);
  });

  it('has nothing for an idle or finished timer', () => {
    for (const status of ['idle', 'completed'] as const) {
      expect(
        buildAndroidRunPlan({
          timer: { ...createTimerState(STAGES), status },
          asOfMs: T0,
          runId: 'run',
          title: null,
          presetId: '',
        })
      ).toBeNull();
    }
  });
});

describe('androidRunPlanChanged', () => {
  it('does not count time passing, across a stage end too', () => {
    const first = plan(running());
    for (const seconds of [0.25, 45, 89.9, 120]) {
      const at = T0 + seconds * 1000;
      const later = plan(projectState(running(), T0, at), at);
      expect(androidRunPlanChanged(first, later)).toBe(false);
    }
  });

  it('counts a pause, a skip, a later resume and a new title', () => {
    const first = plan(running());
    const paused = timerReducer(running(), { type: 'PAUSE' });
    expect(androidRunPlanChanged(first, plan(paused))).toBe(true);
    const skipped = timerReducer(running(), { type: 'NEXT_STAGE' });
    expect(androidRunPlanChanged(first, plan(skipped))).toBe(true);
    expect(androidRunPlanChanged(first, plan(running(), T0 + 5000))).toBe(true);
    expect(androidRunPlanChanged(first, plan(running(), T0, 'Other'))).toBe(
      true
    );
    expect(androidRunPlanChanged(null, first)).toBe(true);
  });

  it('leaves a paused run alone however long it is paused', () => {
    const paused = timerReducer(running(), { type: 'PAUSE' });
    expect(
      androidRunPlanChanged(plan(paused), plan(paused, T0 + 600_000))
    ).toBe(false);
  });
});

describe('restoreAndroidRun', () => {
  it('gives back the state the plan was built from', () => {
    const at = T0 + 100_000;
    const timer = projectState(running(), T0, at);
    expect(restoreAndroidRun(stored(plan(timer, at)))).toEqual({
      timer,
      anchorMs: at,
      presetId: 'p1',
    });
  });

  it('opens on the next stage that takes time at a boundary', () => {
    const restored = restoreAndroidRun(
      stored(plan(running()), { positionMs: 90_000, status: 'paused' })
    );
    expect(restored?.timer).toMatchObject({
      currentStageIndex: 2,
      remainingSeconds: 60,
      status: 'paused',
    });
  });

  it('is completed past the end, and when Android says so', () => {
    for (const change of [
      { positionMs: 150_000 },
      { status: 'completed' as const, positionMs: 150_000 },
    ]) {
      expect(
        restoreAndroidRun(stored(plan(running()), change))?.timer
      ).toMatchObject({
        currentStageIndex: 2,
        remainingSeconds: 0,
        status: 'completed',
      });
    }
  });

  it('is null when the saved stages cannot be read', () => {
    for (const restore of ['', '{}', '{"stages":[],"presetId":""}']) {
      expect(
        restoreAndroidRun(stored(plan(running()), { restore }))
      ).toBeNull();
    }
  });
});

describe('parseAndroidTimerReply', () => {
  it('reads a reply with and without a run, and refuses anything else', () => {
    expect(parseAndroidTimerReply('{"rev":3,"accepted":true}')).toEqual({
      rev: 3,
      accepted: true,
    });
    const run = stored(plan(running()));
    expect(
      parseAndroidTimerReply(JSON.stringify({ rev: 4, accepted: false, run }))
        .run
    ).toEqual(run);
    expect(() => parseAndroidTimerReply('{"accepted":true}')).toThrow();
  });
});
