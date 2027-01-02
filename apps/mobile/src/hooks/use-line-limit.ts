import { useWindowDimensions } from 'react-native';

/**
 * `numberOfLines` for a row's text: the given limit at the default text size,
 * none once the reader has enlarged the text. A list stays compact for most
 * people, and nobody who needs bigger letters has words cut off for it.
 */
export function useLineLimit(lines: number): number | undefined {
  return useWindowDimensions().fontScale > 1 ? undefined : lines;
}
