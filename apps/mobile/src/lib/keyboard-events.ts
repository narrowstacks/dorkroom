import { Keyboard } from 'react-native';

/**
 * The keyboard's show and hide, with its height from the window's bottom edge.
 * React Native's own events are right on iOS; on Android they never report the
 * "will" half and miss a keyboard raised in a `Modal`, so `.android.ts` takes
 * them from react-native-keyboard-controller.
 */
interface Subscription {
  remove: () => void;
}

export function onKeyboardWillShow(
  listener: (height: number) => void
): Subscription {
  return Keyboard.addListener('keyboardWillShow', (event) =>
    listener(event.endCoordinates.height)
  );
}

export function onKeyboardDidShow(
  listener: (height: number) => void
): Subscription {
  return Keyboard.addListener('keyboardDidShow', (event) =>
    listener(event.endCoordinates.height)
  );
}

export function onKeyboardWillHide(listener: () => void): Subscription {
  return Keyboard.addListener('keyboardWillHide', listener);
}

/** The height of the keyboard that is up, or null with none. */
export function currentKeyboardHeight(): number | null {
  return Keyboard.metrics()?.height ?? null;
}
