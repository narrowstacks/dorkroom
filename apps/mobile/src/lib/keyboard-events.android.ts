import {
  KeyboardController,
  KeyboardEvents,
} from 'react-native-keyboard-controller';

/** See `keyboard-events.ts`. */
interface Subscription {
  remove: () => void;
}

export function onKeyboardWillShow(
  listener: (height: number) => void
): Subscription {
  return KeyboardEvents.addListener('keyboardWillShow', (event) =>
    listener(event.height)
  );
}

export function onKeyboardDidShow(
  listener: (height: number) => void
): Subscription {
  return KeyboardEvents.addListener('keyboardDidShow', (event) =>
    listener(event.height)
  );
}

export function onKeyboardWillHide(listener: () => void): Subscription {
  return KeyboardEvents.addListener('keyboardWillHide', () => listener());
}

/** The height of the keyboard that is up, or null with none. */
export function currentKeyboardHeight(): number | null {
  return KeyboardController.isVisible()
    ? KeyboardController.state().height
    : null;
}
