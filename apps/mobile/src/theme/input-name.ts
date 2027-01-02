import { Platform } from 'react-native';

/**
 * How a text field gets its spoken name from the visible label beside it, whose
 * `nativeID` is `labelId`. On Android an `accessibilityLabel` is read in place
 * of the text in the field, so the field points at its label instead.
 */
export function inputName(labelId: string, name: string, os = Platform.OS) {
  return os === 'android'
    ? { accessibilityLabelledBy: labelId }
    : { accessibilityLabel: name };
}

/**
 * The same for a field with no visible label. Android reads its placeholder
 * as the name, and `name` after it.
 */
export function unlabelledInputName(name: string, os = Platform.OS) {
  return os === 'android'
    ? { accessibilityHint: name }
    : { accessibilityLabel: name };
}
