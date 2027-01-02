// Android plays the in-app beeps on the media volume, which silent mode leaves
// alone, and the background alerts as alarms (`modules/dorkroom-system`), whose
// sound and vibration the user sets per kind in the system settings.
export const HAS_SILENT_MODE_SETTING = false;

export const TIMER_SOUND_FOOTER =
  'Timer beeps use the media volume while Dorkroom is open. Alerts while it is in the background use the alarm volume, also in silent mode. Change their sound and vibration under Notifications in the Android settings for Dorkroom.';
