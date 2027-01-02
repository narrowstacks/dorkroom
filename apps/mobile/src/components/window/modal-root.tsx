import type { ReactNode } from 'react';

/**
 * The root of an RN `Modal`'s content, around its `SafelightRoot`. Nothing on
 * iOS. On Android a Modal is a window of its own, which needs its own gesture
 * root (gestures inside it are dead without one) and safe-area provider
 * (`.android.tsx`).
 */
export function ModalRoot({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
