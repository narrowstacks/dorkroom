import type { ReactNode } from 'react';

/**
 * Around the whole app, inside the gesture and safe-area roots. Nothing on
 * iOS; on Android it runs the keyboard tracking every sheet and form reads and
 * measures the window (`.android.tsx`).
 */
export function AppWindow({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
