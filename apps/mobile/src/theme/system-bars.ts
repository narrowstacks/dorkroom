/**
 * The system's own bars for the current mode, as native-stack options: light
 * status bar content always, and the bar hidden while safelight mode is on.
 * Android hides its navigation bar too (`.android.ts`); iOS hides the home
 * indicator through `autoHideHomeIndicator`.
 */
export function systemBarOptions(safelightOn: boolean) {
  return { statusBarStyle: 'light', statusBarHidden: safelightOn } as const;
}
