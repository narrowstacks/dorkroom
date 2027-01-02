import { Search, X } from 'lucide-react-native';
import type { Ref } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { SINGLE_LINE_INPUT } from '@/theme/single-line-input';
import { useDimInk } from '@/theme/use-phase-accent';

interface SearchBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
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
  onFocus,
  ref,
}: SearchBarProps) {
  const placeholderColor = useDimInk('#71717a');
  return (
    <View className="flex-row items-center gap-2 rounded-xl border-hw border-line bg-surface px-3">
      <Search size={18} color="#a1a1aa" />
      <TextInput
        ref={ref}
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
        className="min-h-12 flex-1 py-3 text-base text-white"
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={8}
        >
          <X size={18} color="#a1a1aa" />
        </Pressable>
      ) : null}
    </View>
  );
}
