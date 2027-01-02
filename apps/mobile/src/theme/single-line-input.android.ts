import type { TextStyle } from 'react-native';

/**
 * See `single-line-input.ts`. Android centres the text in its line, and a line
 * 0 high draws nothing: every one-line field looked empty. The font's extra
 * padding goes, so the text sits in the middle of the field.
 */
export const SINGLE_LINE_INPUT: TextStyle = { includeFontPadding: false };
