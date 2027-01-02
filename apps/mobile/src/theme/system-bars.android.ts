/** See `system-bars.ts`. A swipe from the edge brings both bars back. */
export function systemBarOptions(safelightOn: boolean) {
  return {
    statusBarStyle: 'light',
    statusBarHidden: safelightOn,
    navigationBarHidden: safelightOn,
  } as const;
}
