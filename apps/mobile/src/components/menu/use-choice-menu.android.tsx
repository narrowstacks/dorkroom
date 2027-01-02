import { useState } from 'react';
import type { Choice, ChoiceMenu } from './choice';
import { MenuSheet } from './menu-sheet';

/** See `use-choice-menu.tsx`. */
export function useChoiceMenu(
  title: string,
  choices: readonly Choice[]
): ChoiceMenu {
  const [visible, setVisible] = useState(false);
  return {
    menu: (
      <MenuSheet
        visible={visible}
        title={title}
        groups={[choices]}
        onClose={() => setVisible(false)}
      />
    ),
    present: () => setVisible(true),
  };
}
