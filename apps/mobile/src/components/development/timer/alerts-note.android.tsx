import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { Button } from '@/components/button';
import {
  getAlertAccess,
  openExactAlarmSettings,
  openNotificationSettings,
} from '@/lib/timer/timer-alerts.android';

/**
 * Said under a run that would be silent or late with the app in the
 * background, with a way to put it right. Both permissions are read again when
 * the app comes back to the front, so it goes away once they are on.
 */
export function AlertsNote({ alertsDenied }: { alertsDenied: boolean }) {
  // A new key reads the permissions again when the question is answered.
  return <AccessNote key={String(alertsDenied)} />;
}

function AccessNote() {
  const [access, setAccess] = useState(getAlertAccess);
  useEffect(() => {
    const read = () => setAccess(getAlertAccess());
    read();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => subscription.remove();
  }, []);

  if (!access.notifications) {
    return (
      <View className="items-center gap-2">
        <Text className="text-center text-xs text-ink-50">
          Notifications are off, so there are no alerts while Dorkroom is in the
          background.
        </Text>
        <Button
          label="Turn on notifications"
          variant="plain"
          onPress={openNotificationSettings}
        />
      </View>
    );
  }
  if (!access.exactAlarms) {
    return (
      <View className="items-center gap-2">
        <Text className="text-center text-xs text-ink-50">
          Alarms and reminders are off for Dorkroom, so Android may tell you
          minutes late that a stage is done.
        </Text>
        <Button
          label="Allow alarms on time"
          variant="plain"
          onPress={openExactAlarmSettings}
        />
      </View>
    );
  }
  return null;
}
