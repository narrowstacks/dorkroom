import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { createResultAnnouncer } from '@/lib/result-announcer';

interface AnnounceResultOptions {
  /** See `ResultReport.changeKey`. */
  changeKey?: string;
  /** Quiet period before speaking. Read once, on mount. */
  delayMs?: number;
}

// Announced the same way on iOS and Android. An `accessibilityLiveRegion` on
// the result would be native to Android, but it speaks on every change, with no
// debounce, no first-render baseline and no way to hold back an invalid result.
// Never put one on a result that uses this hook: TalkBack would read it twice.
// `queue` (iOS only) waits for VoiceOver to finish the control that was changed.
const speak = (phrase: string) =>
  AccessibilityInfo.announceForAccessibilityWithOptions(phrase, {
    queue: true,
  });

/**
 * Tells VoiceOver or TalkBack about a calculator result once it settles. Pass
 * null while the inputs are invalid and nothing is spoken. The rules (debounce,
 * silent on open and on hidden screens) are in `createResultAnnouncer`.
 */
export function useAnnounceResult(
  text: string | null,
  { changeKey, delayMs }: AnnounceResultOptions = {}
): void {
  const focused = useIsFocused();
  const [announcer] = useState(() => createResultAnnouncer(speak, delayMs));
  // Before the report below, so the first report is always the baseline.
  useEffect(() => announcer.start(), [announcer]);
  useEffect(() => {
    announcer.report({ text, changeKey, focused });
  }, [announcer, text, changeKey, focused]);
}
