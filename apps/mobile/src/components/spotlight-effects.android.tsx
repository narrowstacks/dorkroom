import { setItems } from 'expo-quick-actions';
import { useEffect } from 'react';
import { QUICK_ACTION_ITEMS } from '@/lib/quick-action-items';

/**
 * What the launcher offers of the app on Android: the four shortcuts on a long
 * press of its icon. There is no counterpart of the Spotlight index: Android
 * has no search of app content that stays on the phone for an app to fill, and
 * a launcher shows four shortcuts at most, which these take. Neither the
 * Spotlight sync nor its catalog queries are in this bundle.
 */
export function SpotlightEffects() {
  useEffect(() => {
    setItems([...QUICK_ACTION_ITEMS]).catch(() => {
      // No launcher support, or no activity yet: the next launch sets them.
    });
  }, []);
  return null;
}
