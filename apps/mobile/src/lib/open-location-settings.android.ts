import { Linking } from 'react-native';

/** Opens the phone's Location settings, where its switch is. */
export async function openLocationSettings(): Promise<void> {
  try {
    await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
  } catch {
    // Some phones have no such page; the app's own settings always exist.
    await Linking.openSettings();
  }
}
