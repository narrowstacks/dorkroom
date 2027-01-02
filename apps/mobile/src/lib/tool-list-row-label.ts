/** The row's one spoken label. */
export function toolListRowLabel(label: string, external: boolean): string {
  return external ? `${label}, opens in the browser` : label;
}
