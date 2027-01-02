import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { WindowHeightContext } from './window-height';

/**
 * Android's keyboard never resizes this edge-to-edge window, so the provider
 * reports its height (from the window's bottom edge, the navigation bar
 * included) to everything that must move out of its way.
 */
export function AppWindow({ children }: { children: ReactNode }) {
  const [height, setHeight] = useState(0);
  return (
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      <View
        style={{ flex: 1 }}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      >
        <WindowHeightContext.Provider value={height}>
          {children}
        </WindowHeightContext.Provider>
      </View>
    </KeyboardProvider>
  );
}
