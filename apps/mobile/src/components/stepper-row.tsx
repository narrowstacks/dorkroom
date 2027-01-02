import { Children, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { stacksSteppers } from './stepper-layout';

/** The screen's and the card's side padding together, and `gap-3`, in points. */
const CARD_INSET = 56;
const COLUMN_GAP = 10.5;

/**
 * Labelled steppers in a card: side by side while each has room for its number
 * between two full-size buttons, otherwise one under the other.
 */
export function StepperRow({ children }: { children: ReactNode }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = stacksSteppers({
    count: Children.count(children),
    windowWidth: width,
    fontScale,
    inset: CARD_INSET,
    gap: COLUMN_GAP,
  });
  return (
    <View className={stacked ? 'gap-3' : 'flex-row gap-3'}>
      {Children.map(children, (child) => (
        <View className={stacked ? 'gap-1' : 'flex-1 gap-1'}>{child}</View>
      ))}
    </View>
  );
}
