// Keeps the timer store and the run Android holds (`modules/dorkroom-system`)
// in step. The store is the source of truth while the app runs: `sync` sends it
// over when something but the time changed. Android changes the run only when a
// notification button is pressed, possibly with the app suspended or gone, and
// raises the revision when it does; `catchUp` takes that into the store. A push
// based on an older revision is refused, so a press is never lost to a screen
// that had not heard of it. The native module comes in as a dependency.
import type { DorkroomSystemModule } from '../../../modules/dorkroom-system';
import {
  type AndroidRunPlan,
  androidRunPlanChanged,
  type AndroidTimerReply,
  buildAndroidRunPlan,
  parseAndroidTimerReply,
  restoreAndroidRun,
} from './android-run';
import { isRunActive, type TimerStore } from './timer-store';
import { DONE_SHOWN_MS } from './widget-timeline';

export type AndroidTimerNative = Pick<
  DorkroomSystemModule,
  'getTimer' | 'pushTimer' | 'finishTimer' | 'clearTimer'
>;

export interface AndroidRunControllerDeps {
  native: AndroidTimerNative;
  store: TimerStore;
  titleOf: (presetId: string) => string | null;
  /** Whether the app is in front. */
  isActive: () => boolean;
  now?: () => number;
}

export interface AndroidRunController {
  /**
   * At launch, before anything reads the store: pick up a run that outlived the
   * last process, or one that finished in the last half hour.
   */
  restore: () => void;
  /** Take over what a notification button changed. Cheap when nothing did. */
  catchUp: () => void;
  /** Send the store's run if it changed. Safe to call on every tick. */
  sync: () => void;
}

export function createAndroidRunController(
  deps: AndroidRunControllerDeps
): AndroidRunController {
  const { native, store, titleOf, isActive, now = Date.now } = deps;
  let rev = 0;
  /** What Android holds, as far as this process knows. */
  let held:
    { kind: 'none' | 'finished' } | { kind: 'run'; plan: AndroidRunPlan } = {
    kind: 'none',
  };
  let runId: string | null = null;

  const planOf = (id: string): AndroidRunPlan | null => {
    const { timer, selectedPresetId, anchorMs } = store.getSnapshot();
    return buildAndroidRunPlan({
      timer,
      asOfMs: anchorMs,
      runId: id,
      title: titleOf(selectedPresetId),
      presetId: selectedPresetId,
    });
  };

  const clear = () => {
    const reply = parseAndroidTimerReply(native.clearTimer(rev));
    if (!reply.accepted) {
      adopt(reply);
      return;
    }
    rev = reply.rev;
    held = { kind: 'none' };
    runId = null;
  };

  /** Android's run replaces the store's. */
  function adopt(reply: AndroidTimerReply): void {
    rev = reply.rev;
    const { run } = reply;
    if (run === undefined) {
      held = { kind: 'none' };
      runId = null;
      return;
    }
    const restored = restoreAndroidRun(run);
    if (restored === null) {
      // Written by another version of the app: nothing to go on.
      clear();
      return;
    }
    store.adopt(restored.timer, restored.anchorMs, restored.presetId);
    runId = run.runId;
    const plan = planOf(run.runId);
    held = plan === null ? { kind: 'finished' } : { kind: 'run', plan };
  }

  const read = (): AndroidTimerReply =>
    parseAndroidTimerReply(native.getTimer());

  return {
    restore: () => {
      const reply = read();
      rev = reply.rev;
      if (reply.run === undefined) return;
      if (
        reply.run.status === 'completed' &&
        now() - reply.run.finishedAtMs > DONE_SHOWN_MS
      ) {
        clear();
        return;
      }
      adopt(reply);
    },
    catchUp: () => {
      const reply = read();
      if (reply.rev !== rev) adopt(reply);
    },
    sync: () => {
      const { timer, anchorMs } = store.getSnapshot();
      if (!isRunActive(timer)) {
        if (timer.status !== 'completed') {
          if (held.kind !== 'none') clear();
          runId = null;
          return;
        }
        // Out of the foreground a run ends by its time running out, and
        // Android's own alarm announces that: ending it here would silence it.
        if (held.kind !== 'run' || !isActive()) return;
        const reply = parseAndroidTimerReply(native.finishTimer(rev));
        if (!reply.accepted) {
          adopt(reply);
          return;
        }
        rev = reply.rev;
        held = { kind: 'finished' };
        runId = null;
        return;
      }
      runId ??= String(Math.round(anchorMs));
      const plan = planOf(runId);
      if (plan === null) return;
      if (held.kind === 'run' && !androidRunPlanChanged(held.plan, plan))
        return;
      const reply = parseAndroidTimerReply(
        native.pushTimer(JSON.stringify(plan), rev)
      );
      if (!reply.accepted) {
        adopt(reply);
        return;
      }
      rev = reply.rev;
      held = { kind: 'run', plan };
    },
  };
}
