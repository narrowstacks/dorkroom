import { useFonts } from 'expo-font';
import regular from 'expo-symbols/androidWeights/regular';
import { Text, View } from 'react-native';
import { materialSymbol } from '@/theme/symbols';
import type { AppSymbolProps } from './app-symbol-props';

const FONT = { [regular.name]: regular.font };

/**
 * The Material twin of an SF Symbol. Drawn here rather than by expo-symbols'
 * own view because that one scales the glyph with the system font size but not
 * the box around it, so at a large font size the symbol was cut off.
 */
export function AppSymbol({ name, size, tintColor }: AppSymbolProps) {
  const [loaded] = useFonts(FONT);
  const { glyph, quarterTurn } = materialSymbol(name);
  return (
    <View
      style={{ width: size, height: size }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {loaded ? (
        <Text
          allowFontScaling={false}
          style={{
            width: size,
            height: size,
            color: tintColor,
            fontFamily: regular.name,
            fontSize: size,
            lineHeight: size,
            includeFontPadding: false,
            textAlign: 'center',
            transform: quarterTurn ? [{ rotate: '90deg' }] : undefined,
          }}
        >
          {String.fromCodePoint(glyph)}
        </Text>
      ) : null}
    </View>
  );
}
