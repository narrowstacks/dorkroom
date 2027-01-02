import { AppState } from 'react-native';

/**
 * Pulling down Quick Settings over the app leaves it active; it only loses the
 * window's focus. So the Safelight tile's value is read when the focus returns.
 */
export function watchSafelightSwitch(reconcile: () => void): void {
  AppState.addEventListener('focus', reconcile);
}
