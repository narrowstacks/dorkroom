// The Process Timer run as the Android module stores it. Android announces
// stages, counts them down in a notification and answers its buttons with the
// app suspended or gone, so the whole run goes over once: every stage and cue
// as an offset from the start, and how far in it is. Pausing or skipping only
// moves that one number, on either side. Pure: no native calls, no clock.
import { z } from 'zod';
import { upcomingCues } from './cues';
import { computeStageSchedule, createTimerState } from './engine';
import {
  DEFAULT_TITLE,
  LIVE_ACTIVITY_URL,
  stageNote,
  TIME_TOLERANCE_MS,
} from './live-activity-props';
import { timerStageSchema } from './presets';
import type { TimerStage, TimerState } from './types';

export interface AndroidRunPlan {
  runId: string;
  title: string;
  /** Opened by a tap. */
  url: string;
  status: 'running' | 'paused';
  /** Milliseconds into the run at `asOfMs` (wall clock). */
  positionMs: number;
  asOfMs: number;
  stages: {
    name: string;
    startMs: number;
    endMs: number;
    note: string | null;
  }[];
  cues: {
    atMs: number;
    kind: 'stage' | 'agitate';
    title: string;
    body: string;
  }[];
  /** What the app needs to pick the run up again (`RestoreData`), opaque to Android. */
  restore: string;
}

export interface PlanInput {
  timer: TimerState;
  /** The wall-clock time `timer` describes (the store's anchor). */
  asOfMs: number;
  runId: string;
  title: string | null;
  presetId: string;
}

const toMs = (seconds: number): number => Math.round(seconds * 1000);

/** Seconds from the start of the run to where `timer` is. */
function positionSeconds(timer: TimerState): number {
  const current = computeStageSchedule(timer.stages)[timer.currentStageIndex];
  if (current === undefined) return 0;
  return Math.max(
    current.startOffsetSeconds,
    current.endOffsetSeconds - timer.remainingSeconds
  );
}

/** The plan for a run that is running or paused; null for any other state. */
export function buildAndroidRunPlan(input: PlanInput): AndroidRunPlan | null {
  const { timer, asOfMs, runId, presetId } = input;
  const { status, stages } = timer;
  if (status !== 'running' && status !== 'paused') return null;
  if (stages.length === 0) return null;
  const title = input.title?.trim();
  const wholeRun: TimerState = {
    ...createTimerState(stages),
    status: 'running',
  };
  return {
    runId,
    title: title ? title : DEFAULT_TITLE,
    url: LIVE_ACTIVITY_URL,
    status,
    positionMs: toMs(positionSeconds(timer)),
    asOfMs: Math.round(asOfMs),
    stages: computeStageSchedule(stages).map((boundary) => ({
      name: boundary.stage.name,
      startMs: toMs(boundary.startOffsetSeconds),
      endMs: toMs(boundary.endOffsetSeconds),
      note: stageNote(boundary.stage),
    })),
    // Every cue of the run, past ones included: Android goes by the position,
    // and has none of iOS's limit of 64 pending notifications.
    cues: upcomingCues(wholeRun, Number.POSITIVE_INFINITY).map((cue) => ({
      atMs: toMs(cue.offsetSeconds),
      kind: cue.kind,
      title: cue.title,
      body: cue.body,
    })),
    restore: JSON.stringify({ stages, presetId }),
  };
}

/** The plan without the two numbers that move as time passes. */
const still = (plan: AndroidRunPlan) => ({
  ...plan,
  positionMs: 0,
  asOfMs: 0,
});

/**
 * Whether Android must be told: anything but time passing. A running plan is
 * the same while the run started at the same moment, a paused one while it
 * stands at the same place, both within the Live Activity's tolerance.
 */
export function androidRunPlanChanged(
  prev: AndroidRunPlan | null,
  next: AndroidRunPlan
): boolean {
  if (prev === null) return true;
  if (JSON.stringify(still(prev)) !== JSON.stringify(still(next))) return true;
  const moving = next.status === 'running' ? 1 : 0;
  const from = prev.positionMs - moving * prev.asOfMs;
  const to = next.positionMs - moving * next.asOfMs;
  return Math.abs(from - to) > TIME_TOLERANCE_MS;
}

const replySchema = z.object({
  /** Goes up with every change; a push names the one it was based on. */
  rev: z.number(),
  /** False when the push was based on an older one. */
  accepted: z.boolean(),
  run: z
    .object({
      runId: z.string(),
      status: z.enum(['running', 'paused', 'completed']),
      positionMs: z.number(),
      asOfMs: z.number(),
      finishedAtMs: z.number(),
      restore: z.string(),
    })
    .optional(),
});

export type AndroidTimerReply = z.infer<typeof replySchema>;
export type AndroidStoredRun = NonNullable<AndroidTimerReply['run']>;

const restoreSchema = z.object({
  stages: z.array(timerStageSchema).min(1),
  presetId: z.string(),
});

/** The module's answer. Throws when it is not one (a module of another version). */
export function parseAndroidTimerReply(text: string): AndroidTimerReply {
  return replySchema.parse(JSON.parse(text));
}

export interface RestoredRun {
  timer: TimerState;
  anchorMs: number;
  presetId: string;
}

/** `stages` at an offset into the run. Past the end is completed. */
function stateAt(
  stages: TimerStage[],
  positionMs: number,
  status: 'running' | 'paused'
): TimerState {
  const schedule = computeStageSchedule(stages);
  const current = schedule.find((b) => toMs(b.endOffsetSeconds) > positionMs);
  if (current === undefined) {
    return {
      stages,
      currentStageIndex: stages.length - 1,
      remainingSeconds: 0,
      status: 'completed',
    };
  }
  return {
    stages,
    currentStageIndex: current.stageIndex,
    remainingSeconds: current.endOffsetSeconds - positionMs / 1000,
    status,
  };
}

/** The timer state of a run Android holds, or null when it cannot be read. */
export function restoreAndroidRun(run: AndroidStoredRun): RestoredRun | null {
  let data: z.infer<typeof restoreSchema>;
  try {
    data = restoreSchema.parse(JSON.parse(run.restore));
  } catch {
    return null;
  }
  const timer =
    run.status === 'completed'
      ? stateAt(data.stages, Number.POSITIVE_INFINITY, 'paused')
      : stateAt(data.stages, run.positionMs, run.status);
  return { timer, anchorMs: run.asOfMs, presetId: data.presetId };
}
