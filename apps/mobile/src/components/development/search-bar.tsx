import { Search, X } from 'lucide-react-native';
import type { Ref } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { INK } from '@/theme/ink';
import { unlabelledInputName } from '@/theme/input-name';
import { SINGLE_LINE_INPUT } from '@/theme/single-line-input';
import { useDimInk } from '@/theme/use-phase-accent';

interface SearchBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  /** Spoken name. Defaults to the placeholder, which disappears on typing. */
  accessibilityLabel?: string;
  onFocus?: () => void;
  ref?: Ref<TextInput>;
}

/**
 * Controlled search input with a leading magnifier and a clear button.
 * Debouncing is the caller's concern — this stays presentational.
 */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search film or developer',
  accessibilityLabel = placeholder,
  onFocus,
  ref,
}: SearchBarProps) {
  const placeholderColor = useDimInk(INK.hint);
  const iconColor = useDimInk(INK.icon);
  return (
    <View className="flex-row items-center gap-2 rounded-xl border-hw border-line bg-surface px-3">
      <Search size={18} color={iconColor} />
      <TextInput
        ref={ref}
        {...unlabelledInputName(accessibilityLabel)}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        keyboardAppearance="dark"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="never"
        // `text-base` sets a line height, and iOS draws the text below the
        // middle of the line it makes in a single-line field.
        style={SINGLE_LINE_INPUT}
        className="min-h-touch flex-1 py-3 text-base text-white"
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          // The negative margin eats the bar's padding, so the cross stays
          // where it was inside a full-size target.
          className="-mr-3 min-h-touch min-w-touch items-center justify-center"
        >
          <X size={18} color={iconColor} />
        </Pressable>
      ) : null}
    </View>
  );
}
