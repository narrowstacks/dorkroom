/**
 * Calls `reconcile` when a switch outside the app may have changed Safelight
 * while the app stayed active. On iOS there is no such moment: opening Control
 * Center makes the app inactive, and the store already listens for its return.
 */
export function watchSafelightSwitch(_reconcile: () => void): void {}
