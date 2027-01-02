import { useEffect, useLayoutEffect, useRef } from 'react';

/** See `use-modal-dismissed.ts`. */
export function useModalDismissed(
  visible: boolean,
  onDismiss: (() => void) | undefined
): void {
  const latest = useRef(onDismiss);
  useLayoutEffect(() => {
    latest.current = onDismiss;
  });
  const wasVisible = useRef(false);
  useEffect(() => {
    if (visible) {
      wasVisible.current = true;
      return;
    }
    if (!wasVisible.current) return;
    wasVisible.current = false;
    // The dialog closes with the commit that hid the Modal; two frames later
    // its window has gone and the activity has the focus again.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => latest.current?.());
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);
}
