import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { createStepperRepeat } from '@/components/stepper-repeat';
import {
  handleStepperAction,
  STEPPER_ACCESSIBILITY_ACTIONS,
  stepperAccessibilityValue,
} from '@/lib/stepper-a11y';

interface StepperProps {
  /** Spoken field name, e.g. "Minutes". Required so VoiceOver can tell steppers apart. */
  label: string;
  value: string;
  onDecrement: () => void;
  onIncrement: () => void;
}

export function Stepper({
  label,
  value,
  onDecrement,
  onIncrement,
}: StepperProps) {
  const [repeater] = useState(() =>
    createStepperRepeat(() => {
      Haptics.selectionAsync();
    })
  );

  // Every render hands over fresh handlers, so a held button keeps stepping
  // from the latest value instead of replaying the press-in closure (#317).
  useEffect(() => {
    repeater.update({ value, onDecrement, onIncrement });
  });

  // Clear any live timers if the component unmounts mid-hold
  useEffect(() => () => repeater.release(), [repeater]);

  return (
    // One adjustable element for VoiceOver and TalkBack: `accessible` groups
    // the children, so the inner buttons and value are not separate focus
    // stops. Touch handling on the Pressables is unaffected.
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={stepperAccessibilityValue(value)}
      accessibilityActions={[...STEPPER_ACCESSIBILITY_ACTIONS]}
      onAccessibilityAction={(event) => {
        handleStepperAction(
          event.nativeEvent.actionName,
          onDecrement,
          onIncrement
        );
      }}
      className="flex-row items-center justify-between rounded-xl border-hw border-line bg-surface p-2"
    >
      <Pressable
        // The adjustable above speaks for both buttons. Android reads inside a
        // group that holds something touchable, so they are hidden by name.
        importantForAccessibility="no-hide-descendants"
        accessible={false}
        onPressIn={() => repeater.press('decrement')}
        onPressOut={repeater.release}
        className="min-h-touch min-w-touch items-center justify-center rounded-lg border-hw border-line bg-surface px-2"
      >
        <Text className="text-xl text-white">−</Text>
      </Pressable>
      <Text className="shrink px-2 text-center text-base font-semibold text-white">
        {value}
      </Text>
      <Pressable
        importantForAccessibility="no-hide-descendants"
        accessible={false}
        onPressIn={() => repeater.press('increment')}
        onPressOut={repeater.release}
        className="min-h-touch min-w-touch items-center justify-center rounded-lg border-hw border-line bg-surface px-2"
      >
        <Text className="text-xl text-white">+</Text>
      </Pressable>
    </View>
  );
}
