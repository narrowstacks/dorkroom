// The Android half of `live-activity.ts`: the same exports, over the local
// module `modules/dorkroom-system`, which posts the ongoing notification, owns
// the exact alarms and redraws the timer widget without the app running. The
// rules are in `android-run-controller.ts` and tested there.
import { AppState } from 'react-native';
import { loadDorkroomSystem } from '../../../modules/dorkroom-system';
import { createAndroidRunController } from './android-run-controller';
import { createFirstActive } from './first-active';
import { createTitleResolver } from './live-activity-controller';
import { listPresets } from './presets-storage';
import { timerStore } from './timer-store';
import type { TimerAction } from './types';

export const firstActive = createFirstActive(AppState);

const findPresetName = (id: string): string | null => {
  try {
    return listPresets().find((p) => p.id === id)?.name ?? null;
  } catch {
    return null;
  }
};

/** A failed call is made again by the next state change; the timer itself goes on. */
const attempt = (call: () => void): void => {
  try {
    call();
  } catch (error) {
    if (__DEV__) console.warn('The timer notification was not updated', error);
  }
};

function start(): () => void {
  const native = loadDorkroomSystem();
  if (native === null) return () => {};
  const controller = createAndroidRunController({
    native,
    store: timerStore,
    titleOf: createTitleResolver(findPresetName),
    isActive: () => AppState.currentState === 'active',
  });
  // Before the first render, so the screens open on the run as it is and the
  // empty store never clears it.
  attempt(controller.restore);
  native.addListener('onTimerChanged', () => attempt(controller.catchUp));
  // A press while JavaScript was suspended sent an event nobody heard. This
  // listener is registered before any screen's, so the store is right first.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') attempt(controller.catchUp);
  });
  return () => attempt(controller.sync);
}

declare global {
  // Fast Refresh re-evaluates this module; a second controller would double the
  // listeners. Development only.
  var __dorkroomAndroidRun: (() => void) | undefined;
}

const sync = __DEV__ ? (globalThis.__dorkroomAndroidRun ??= start()) : start();

/** Send the store's run to the notification, the alarms and the timer widget. */
export const syncLiveActivity: () => void = sync;

/** Pause, resume or skip from outside the timer screen. */
export function runTimerAction(action: TimerAction): Promise<void> {
  timerStore.dispatch(action);
  sync();
  return Promise.resolve();
}
