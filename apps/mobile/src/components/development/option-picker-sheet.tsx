import { matchesSearchQuery } from '@dorkroom/logic';
import { Check } from 'lucide-react-native';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  type ListRenderItem,
  Pressable,
  Text,
  View,
} from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { useLineLimit } from '@/hooks/use-line-limit';
import { usePhaseHue } from '@/theme/use-phase-accent';
import { SearchBar } from './search-bar';

export interface PickerOption<T extends string | number> {
  label: string;
  value: T;
  sublabel?: string;
}

interface OptionPickerSheetProps<T extends string | number> {
  visible: boolean;
  title: string;
  options: PickerOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  onClose: () => void;
  /** Show a search field above the list (for long film/developer lists). */
  searchable?: boolean;
  searchPlaceholder?: string;
}

interface PickerRowProps<T extends string | number> {
  option: PickerOption<T>;
  selected: boolean;
  onSelect: (value: T) => void;
}

// Hoisted constants so no new objects are created per row render.
const SELECTED_STATE = {
  on: { selected: true },
  off: { selected: false },
} as const;

// Memoized so each row only re-renders when its own props change, and its
// onPress is stable per row (avoids per-row closures in the list callback).
const PickerRowInner = <T extends string | number>({
  option,
  selected,
  onSelect,
}: PickerRowProps<T>) => {
  const hue = usePhaseHue();
  const lines = useLineLimit(1);
  const onPress = useCallback(
    () => onSelect(option.value),
    [onSelect, option.value]
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={SELECTED_STATE[selected ? 'on' : 'off']}
      className="min-h-touch flex-row items-center justify-between gap-3 py-3 active:opacity-60"
    >
      <View className="flex-1">
        <Text className="text-base text-white" numberOfLines={lines}>
          {option.label}
        </Text>
        {option.sublabel ? (
          <Text className="text-sm text-ink-50" numberOfLines={lines}>
            {option.sublabel}
          </Text>
        ) : null}
      </View>
      {selected ? <Check size={18} color={hue} /> : null}
    </Pressable>
  );
};
// SAFETY: `memo` returns a component with the identical props contract but an
// erased type parameter; the assertion restores the generic signature.
const PickerRow = memo(PickerRowInner) as typeof PickerRowInner;

/**
 * A single-select list presented in a BottomSheet, optionally searchable.
 * The web equivalent is SearchableSelect — used for the film / developer pickers.
 */
export function OptionPickerSheet<T extends string | number>({
  visible,
  title,
  options,
  value,
  onChange,
  onClose,
  searchable = false,
  searchPlaceholder = 'Search',
}: OptionPickerSheetProps<T>) {
  const [query, setQuery] = useState('');
  const listRef = useRef<FlatList<PickerOption<T>>>(null);

  // New results start at the top, wherever the last ones were scrolled to.
  const search = (text: string) => {
    setQuery(text);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const filtered = useMemo(() => {
    if (!searchable || query.trim() === '') return options;
    return options.filter(
      (o) =>
        matchesSearchQuery(o.label, query) ||
        (o.sublabel ? matchesSearchQuery(o.sublabel, query) : false)
    );
  }, [options, query, searchable]);

  const keyExtractor = useCallback(
    (item: PickerOption<T>) => String(item.value),
    []
  );

  const renderItem = useCallback<ListRenderItem<PickerOption<T>>>(
    ({ item }) => (
      <PickerRow
        option={item}
        selected={item.value === value}
        onSelect={onChange}
      />
    ),
    [value, onChange]
  );

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      {searchable ? (
        <View className="mb-3">
          <SearchBar
            value={query}
            onChangeText={search}
            placeholder={searchPlaceholder}
            accessibilityLabel={`${searchPlaceholder}, ${title}`}
          />
        </View>
      ) : null}
      <FlatList
        ref={listRef}
        data={filtered}
        keyExtractor={keyExtractor}
        keyboardShouldPersistTaps="handled"
        style={LIST_STYLE}
        ItemSeparatorComponent={ItemSeparator}
        ListEmptyComponent={EmptyState}
        renderItem={renderItem}
      />
    </BottomSheet>
  );
}

const LIST_STYLE = { maxHeight: 360 } as const;

function ItemSeparator() {
  return <View className="h-px bg-edge" />;
}

function EmptyState() {
  return <Text className="py-6 text-center text-ink-50">No matches</Text>;
}
