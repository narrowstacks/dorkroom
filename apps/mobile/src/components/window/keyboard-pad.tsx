import type { ReactNode } from 'react';

/** Keeps a centred dialog clear of the keyboard on Android (`.android.tsx`).
 * Nothing on iOS, where the dialog sits above it as it is. */
export function KeyboardPad({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
