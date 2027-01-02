/**
 * Calls `onDismiss` once a Modal that was visible has gone, on Android only,
 * where React Native never fires the Modal's own `onDismiss`. On iOS the
 * Modal does it itself, so this does nothing.
 */
export function useModalDismissed(
  _visible: boolean,
  _onDismiss: (() => void) | undefined
): void {}
