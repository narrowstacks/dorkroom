// What the user is told when a newer version of the app saved the film log:
// this build may show it but not change it (see lib/schema-version.ts).
import { Alert } from 'react-native';
import { isFilmLogReadOnly } from '@/lib/film-log-storage';

/**
 * Call before any film log change the user asked for. True means the change
 * cannot be made and an alert said why, so the caller stops there: a form stays
 * open with what was typed in it, and nothing reports success.
 */
export function blockedByNewerFilmLog(): boolean {
  if (!isFilmLogReadOnly()) return false;
  Alert.alert(
    'Update Dorkroom to make changes',
    'Nothing was saved. This film log was saved by a newer version of Dorkroom, so this version can show it but not change it. Update the app, then try again.'
  );
  return true;
}
