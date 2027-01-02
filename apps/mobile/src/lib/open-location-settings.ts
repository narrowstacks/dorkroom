import { Linking } from 'react-native';

/** Opens where the phone's location is turned on: Dorkroom's own page in
 * Settings, the closest iOS lets an app go. */
export function openLocationSettings(): Promise<void> {
  return Linking.openSettings();
}
