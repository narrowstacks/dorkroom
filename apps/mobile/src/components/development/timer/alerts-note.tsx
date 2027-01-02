import { Text } from 'react-native';

/** Said under a run that will be silent with the app in the background. */
export function AlertsNote({ alertsDenied }: { alertsDenied: boolean }) {
  if (!alertsDenied) return null;
  return (
    <Text className="text-center text-xs text-ink-50">
      Notifications are off, so there are no alerts while Dorkroom is in the
      background. Turn them on in the iOS Settings app.
    </Text>
  );
}
