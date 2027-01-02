import Constants from 'expo-constants';
import type { ErrorBoundaryProps } from 'expo-router';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Button } from '@/components/button';
import { useBackdropStyle } from '@/components/gradient-background';
import { SafelightRoot } from '@/components/safelight/safelight-overlay';
import { SafelightProvider } from '@/components/safelight/safelight-provider';
import { Surface } from '@/components/surface';
import { errorReportText, errorReportUrl } from '@/lib/error-report';

const SYSTEM =
  Platform.OS === 'ios'
    ? `iOS ${Platform.Version}`
    : `Android, API level ${Platform.Version}`;

const CONTENT = {
  flexGrow: 1,
  justifyContent: 'center',
  gap: 16,
  paddingHorizontal: 16,
  paddingVertical: 64,
} as const;

/**
 * What replaces a screen (or a whole tab) that failed to draw. Not built on
 * `Screen`: that reads navigation focus, which may be what broke.
 */
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const backdrop = useBackdropStyle();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        backdrop,
        { flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <ScrollView contentContainerStyle={CONTENT}>
        <Text
          accessibilityRole="header"
          className="text-2xl font-bold text-white"
        >
          Something went wrong
        </Text>
        <Text className="text-base text-ink-70">
          This screen stopped working. Your film log and settings are still
          saved.
        </Text>
        <Button
          variant="commit"
          label="Try again"
          onPress={() => void retry()}
        />
        <Button
          label="Report on GitHub"
          accessibilityHint="Opens your browser with the error and app version filled in"
          onPress={() =>
            void Linking.openURL(
              errorReportUrl({
                error,
                appVersion: Constants.expoConfig?.version,
                system: SYSTEM,
              })
            ).catch(() => undefined)
          }
        />
        <View className="gap-2">
          <Text className="text-sm text-ink-60">
            A report has the text below, the app version and your system
            version. Nothing from your film log is added, and you can read it
            before you send it.
          </Text>
          <Surface compact>
            <Text selectable className="text-sm text-ink-70">
              {errorReportText(error)}
            </Text>
          </Surface>
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * The same view for the root layout, whose own providers are part of what
 * failed, so it brings the ones it needs.
 */
export function RootErrorBoundary(props: ErrorBoundaryProps) {
  return (
    <SafelightProvider>
      <SafelightRoot>
        <SafeAreaProvider>
          <AppErrorBoundary {...props} />
        </SafeAreaProvider>
      </SafelightRoot>
    </SafelightProvider>
  );
}
