// The JS face of the local Android module: the Process Timer's alarms and
// notifications, the home screen widgets and the system settings they depend
// on. The iOS build has no such module, and a dev client built before it
// reports it missing; callers then do nothing.
import { requireOptionalNativeModule } from 'expo';

export interface DorkroomSystemModule {
  /** The stored run, as JSON (`src/lib/timer/android-run.ts` reads it). */
  getTimer(): string;
  /** Replaces the run, unless a notification button changed it since `baseRev`. */
  pushTimer(plan: string, baseRev: number): string;
  /** The run ended in the app. */
  finishTimer(baseRev: number): string;
  /** There is no run any more. */
  clearTimer(baseRev: number): string;
  /** Redraws the notification and resets the alarm, after a permission was granted. */
  refreshTimer(): void;
  /** Stores what one home screen widget shows, as JSON, and redraws it. */
  setWidget(name: string, props: string): void;
  /** Whether notifications, and the stage alerts among them, are on. */
  areAlertsAllowed(): boolean;
  /** Whether alarms may ring on the second; otherwise Android can hold them back. */
  areExactAlarmsAllowed(): boolean;
  openNotificationSettings(): void;
  openExactAlarmSettings(): void;
  /** A button on the notification changed the run. */
  addListener(
    eventName: 'onTimerChanged',
    listener: () => void
  ): { remove(): void };
}

/** The native module, or null when this build does not include it. */
export function loadDorkroomSystem(): DorkroomSystemModule | null {
  return requireOptionalNativeModule<DorkroomSystemModule>('DorkroomSystem');
}
