import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { KeyboardOffsetContext } from '@/hooks/use-keyboard-offset';

/** See `modal-root.tsx`. */
export function ModalRoot({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <KeyboardOffsetContext.Provider value={0}>
          {children}
        </KeyboardOffsetContext.Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
