// The Android half of `timer-alerts.ts`: only the permission. The alerts belong
// to `modules/dorkroom-system`, so expo-notifications is not in the Android build
// at all (see `expo.autolinking` in package.json).
import { PermissionsAndroid, Platform } from 'react-native';
import { loadDorkroomSystem } from '../../../modules/dorkroom-system';

const native = loadDorkroomSystem();

/** Android's module knows by itself when the app is in front. */
export function installNotificationHandler(): void {}

/** What stands between a run and an alert on time. */
export interface AlertAccess {
  notifications: boolean;
  exactAlarms: boolean;
}

export function getAlertAccess(): AlertAccess {
  if (native === null) return { notifications: false, exactAlarms: false };
  return {
    notifications: native.areAlertsAllowed(),
    exactAlarms: native.areExactAlarmsAllowed(),
  };
}

export const openNotificationSettings = (): void =>
  native?.openNotificationSettings();

export const openExactAlarmSettings = (): void =>
  native?.openExactAlarmSettings();

/**
 * Ask for notifications in context, the first time a run starts (Android 13 and
 * later; before that they are on from the start). Android itself stops showing
 * the question after two refusals, and then this only reads the status.
 */
export async function ensureAlertPermission(): Promise<boolean> {
  if (native === null) return false;
  try {
    if (Number(Platform.Version) >= 33 && !native.areAlertsAllowed()) {
      await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      // The run started before the answer, so its notification was dropped.
      native.refreshTimer();
    }
    return native.areAlertsAllowed();
  } catch {
    return false;
  }
}
