import type { TextStyle } from 'react-native';

/**
 * For a one-line `TextInput` with a Tailwind text size class. The class also
 * sets a line height, and iOS draws the text below the middle of the line it
 * makes, so this takes it off again (0 unsets it).
 */
export const SINGLE_LINE_INPUT: TextStyle = { lineHeight: 0 };
