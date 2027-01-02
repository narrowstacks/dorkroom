import { type ReactNode, useContext, useState } from 'react';
import { View } from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import {
  AccessoryRow,
  useAccessoryModel,
} from '@/components/development/timer/timer-accessory';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { KeyboardOffsetContext } from '@/hooks/use-keyboard-offset';
import { SAFELIGHT } from '@/theme/safelight';
import { TAB_BAR_COLOR } from '@/theme/tab-bar';
import { WindowHeightContext } from './window-height';

const TIMER_BAR_HEIGHT = 56;

/** The running Process Timer, directly above the tab bar on every tab: what
 * the tab bar's own accessory shows on iOS. */
function RunningTimerBar() {
  const model = useAccessoryModel();
  const { on } = useSafelight();
  if (model === null) return null;
  return (
    <View
      className="border-t-hw border-line"
      style={{
        height: TIMER_BAR_HEIGHT,
        backgroundColor: on ? SAFELIGHT.background : TAB_BAR_COLOR,
      }}
    >
      <AccessoryRow model={model} inline={false} />
    </View>
  );
}

/**
 * See `tab-frame.tsx`. Android's tabs end above the tab bar, but the app's
 * root safe-area provider still reports the navigation bar under it, so each
 * tab gets a provider of its own, whose insets are measured against the tab.
 */
export function TabFrame({ children }: { children: ReactNode }) {
  const windowHeight = useContext(WindowHeightContext);
  const [height, setHeight] = useState(0);
  // The content starts at the window's top edge, so what is left of the
  // window's height under it is the timer's bar and the tab bar.
  const below = height > 0 && windowHeight > height ? windowHeight - height : 0;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <KeyboardOffsetContext.Provider value={below}>
        <View
          style={{ flex: 1 }}
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
        >
          {children}
        </View>
      </KeyboardOffsetContext.Provider>
      <RunningTimerBar />
    </SafeAreaProvider>
  );
}
