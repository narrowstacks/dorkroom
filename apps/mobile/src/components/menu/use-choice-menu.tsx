import type { ReactNode } from 'react';
import { ActionSheetIOS } from 'react-native';
import type { Choice } from './choice';

/**
 * A short "which one?" menu: the system action sheet on iOS, a `MenuSheet` on
 * Android (`.android.tsx`). Render `menu` in the screen and call `present`.
 */
export function useChoiceMenu(
  _title: string,
  choices: readonly Choice[]
): { menu: ReactNode; present: () => void } {
  const present = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [...choices.map((choice) => choice.label), 'Cancel'],
        cancelButtonIndex: choices.length,
      },
      (index) => choices[index]?.onPress()
    );
  return { menu: null, present };
}
