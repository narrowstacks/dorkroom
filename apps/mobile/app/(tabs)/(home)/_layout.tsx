import { Stack } from 'expo-router';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { TabFrame } from '@/components/window/tab-frame';
import { chromeOptions } from '@/theme/stack-chrome';
import { STANDARD_TITLE } from '@/theme/stack-header-options';

// A deep link to Settings builds Home underneath it, so Back has somewhere to go.
export const unstable_settings = { initialRouteName: 'index' };

export { AppErrorBoundary as ErrorBoundary } from '@/components/error-view';

/**
 * The stack behind the Search tab: Home, with no native header (it has its own
 * search row), and the app's one Settings screen, what Settings opens, and
 * Edit favorites pushed on top of it.
 */
export default function HomeLayout() {
  const { on } = useSafelight();
  return (
    <TabFrame>
      <Stack screenOptions={chromeOptions(on)}>
        {/* The title is only what Settings' Back button says. */}
        <Stack.Screen
          name="index"
          options={{ title: 'Search', headerShown: false }}
        />
        {/* An ordinary pushed screen, so a link that arrives while it is open
          pushes the tool on top with a working Back. */}
        <Stack.Screen
          name="settings"
          options={{ title: 'Settings', ...STANDARD_TITLE }}
        />
        {/* Edit favorites (#734), pushed from Home's favorites row the same
          way. It takes no params, so an outside link can only open it. */}
        <Stack.Screen
          name="favorites"
          options={{ title: 'Edit favorites', ...STANDARD_TITLE }}
        />
        {/* Film log backup and restore (#533), opened from Settings. The Film
            Log opens the same screens in its own stack. */}
        <Stack.Screen
          name="film-log-backup"
          options={{ title: 'Back up', ...STANDARD_TITLE }}
        />
        <Stack.Screen
          name="film-log-restore"
          options={{ title: 'Restore', ...STANDARD_TITLE }}
        />
        <Stack.Screen
          name="licenses"
          options={{ title: 'Open-source licenses', ...STANDARD_TITLE }}
        />
      </Stack>
    </TabFrame>
  );
}
