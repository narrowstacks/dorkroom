import { Pressable, StyleSheet, Text, View } from 'react-native';

interface ShutterButtonProps {
  onPress: () => void;
}

/** Camera-style shutter: filled white core, thin white ring, a + inside. */
export function ShutterButton({ onPress }: ShutterButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Capture a photo and log a frame"
      // A style callback is ignored by NativeWind's interop; pressed feedback
      // is a class.
      className="active:opacity-70"
      style={styles.ring}
    >
      <View style={styles.core}>
        {/* An icon in a fixed-size core, so it does not grow with the text size. */}
        <Text allowFontScaling={false} style={styles.plus}>
          +
        </Text>
      </View>
    </Pressable>
  );
}

/** Keeps the white ring and core apart from a white scene. */
const EDGE = '0 0 5px rgba(0,0,0,0.6)';

const styles = StyleSheet.create({
  // iOS-Camera shutter: a wide, thin ring with a clear gap to the filled core.
  ring: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    boxShadow: EDGE,
  },
  core: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
    boxShadow: EDGE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { color: '#0b0b0c', fontSize: 32, fontWeight: '300', lineHeight: 34 },
});
