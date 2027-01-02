import { Alert, Linking } from 'react-native';
import { NeutralButton } from '@/components/neutral-button';
import type { LocatedFrame } from '@/lib/frame-map-items';
import { geoUri } from '@/lib/frame-plot';

/** See `open-in-maps.tsx`. Nothing leaves the app until this is tapped. */
export function OpenInMaps({ frame }: { frame: LocatedFrame }) {
  const open = async () => {
    try {
      await Linking.openURL(geoUri(frame, `Frame ${frame.frameNumber}`));
    } catch {
      Alert.alert(
        'No maps app',
        'There is no app on this phone that can show a place on a map.'
      );
    }
  };
  return (
    <NeutralButton
      label="Open in Maps"
      onPress={() => void open()}
      accessibilityLabel={`Open frame ${frame.frameNumber} in Maps`}
    />
  );
}
