// The one way to hand a file to another app.
//
// iOS: RN's own `Share.share({ url })` opens the share sheet with the file (the
// sheet types it from its extension). Android's `Share` ignores `url` and shares
// text only, so there expo-sharing wraps the file in a content:// URI with a
// read grant and opens the system chooser.
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

export interface ShareFileOptions {
  /** What Android matches apps against, e.g. `text/csv`. Without it the type is
   * guessed from the extension. Unused on iOS. */
  mimeType?: string;
  /** The Apple type identifier. Kept for callers that know it; the iOS sheet
   * reads the extension today. */
  uti?: string;
  /** Title of Android's chooser. Unused on iOS. */
  dialogTitle?: string;
}

/**
 * Opens the system share sheet with a `file://` URI from the app's own document
 * or cache folder. Rejects when the sheet could not be opened.
 *
 * Closing the sheet is not an error. Do not hold a lock until this settles: on
 * iOS, choosing an app and then cancelling inside it settles nothing.
 */
export async function shareFile(
  uri: string,
  options: ShareFileOptions = {}
): Promise<void> {
  if (Platform.OS === 'android') {
    await Sharing.shareAsync(uri, {
      mimeType: options.mimeType,
      UTI: options.uti,
      dialogTitle: options.dialogTitle,
    });
    return;
  }
  await Share.share({ url: uri });
}
