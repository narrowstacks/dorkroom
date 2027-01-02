// Android's alerts are not scheduled when the app leaves the foreground: the
// whole run is with the native module from the start (`live-activity.android.ts`),
// which stays quiet while the app is in front. So there is nothing to do here.
import type { BackgroundAlerts } from './background-alerts';

const nothing = () => Promise.resolve();

export const backgroundAlerts: BackgroundAlerts = {
  ensure: nothing,
  foreground: nothing,
  stop: nothing,
};
