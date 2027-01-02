import type { ReactNode } from 'react';

/**
 * Around a tab's stack. Nothing on iOS, where the tab bar gives each tab its
 * insets and holds the running timer itself. On Android (`.android.tsx`) it
 * corrects the insets for a tab that ends above the bar and shows the running
 * timer there.
 */
export function TabFrame({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
