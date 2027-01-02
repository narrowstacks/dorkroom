// What the user is told when the film log may be shown but not changed: a newer
// version of the app saved it (see lib/schema-version.ts), or a restore has yet
// to finish (see lib/backup/journal.ts).
import { Alert } from 'react-native';
import { runFailureText } from '@/lib/backup/backup-text';
import { isFilmLogReadOnly, isRestoreUnfinished } from '@/lib/film-log-storage';

/**
 * Call before any film log change the user asked for. True means the change
 * cannot be made and an alert said why, so the caller stops there: a form stays
 * open with what was typed in it, and nothing reports success.
 */
export function blockedByNewerFilmLog(): boolean {
  if (!isFilmLogReadOnly()) return false;
  if (isRestoreUnfinished()) {
    Alert.alert(
      'Open Dorkroom again to make changes',
      `Nothing was saved. ${runFailureText('waiting')}`
    );
    return true;
  }
  Alert.alert(
    'Update Dorkroom to make changes',
    'Nothing was saved. This film log was saved by a newer version of Dorkroom, so this version can show it but not change it. Update the app, then try again.'
  );
  return true;
}
