import { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  SectionList,
  type SectionListRenderItem,
  Text,
  View,
} from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { SearchBar } from '@/components/development/search-bar';
import { PickerChevron } from '@/components/picker-chevron';
import type { FilmStock } from '@/schemas/film-log.schema';
import { selectableRowStyle, useSelectionTint } from '@/theme/use-phase-accent';
import { buildFilmSections, type FilmSection } from './film-stock-picker-logic';

interface FilmStockPickerProps {
  label: string;
  value: string | undefined;
  films: readonly FilmStock[];
  /** Whole stock so the caller can seed process/EI from it. */
  onSelect: (stock: FilmStock) => void;
  placeholder?: string;
}

/**
 * The Film field: same chrome as `SelectField`, but opens a searchable,
 * brand-grouped `SectionList` instead of a flat `ScrollView` — needed once
 * the catalog went from ~30 stubbed stocks to the full live film database.
 */
export function FilmStockPicker({
  label,
  value,
  films,
  onSelect,
  placeholder = 'Select',
}: FilmStockPickerProps) {
  const [open, setOpen] = useState(false);
  const tint = useSelectionTint();
  const [query, setQuery] = useState('');
  const listRef = useRef<SectionList<FilmStock, FilmSection>>(null);
  const selected = films.find((f) => f.id === value);

  const sections = useMemo(
    () => buildFilmSections(films, query),
    [films, query]
  );

  // New results start at the top, wherever the last ones were scrolled to.
  const search = (text: string) => {
    setQuery(text);
    listRef.current?.getScrollResponder()?.scrollTo({ y: 0, animated: false });
  };

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const renderItem: SectionListRenderItem<FilmStock, FilmSection> = ({
    item,
  }) => {
    const isSelected = item.id === value;
    return (
      <Pressable
        onPress={() => {
          onSelect(item);
          close();
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        className="min-h-touch rounded-xl border px-4 py-3"
        style={selectableRowStyle(tint, isSelected)}
      >
        <Text className="text-base text-white">
          {item.brand} {item.name}
        </Text>
        <Text className="text-sm text-ink-50">ISO {item.iso}</Text>
      </Pressable>
    );
  };

  return (
    <View className="gap-1">
      <Text className="text-sm text-ink-60">{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected ? `${selected.brand} ${selected.name}` : placeholder}`}
        className="min-h-touch flex-row items-center justify-between gap-3 rounded-xl border-hw border-line bg-surface px-4 py-3"
      >
        <Text
          className={
            selected
              ? 'flex-1 text-base text-white'
              : 'flex-1 text-base text-ink-40'
          }
        >
          {selected ? `${selected.brand} ${selected.name}` : placeholder}
        </Text>
        <PickerChevron />
      </Pressable>

      <BottomSheet visible={open} title={label} onClose={close}>
        <View className="mb-3">
          <SearchBar
            value={query}
            onChangeText={search}
            placeholder="Search brand or film"
          />
        </View>
        <SectionList
          ref={listRef}
          sections={sections}
          keyExtractor={(item) => item.id}
          // Enough rows to fill the list at once: the sheet takes its height from
          // the first ones and does not grow when the rest load as it slides in.
          initialNumToRender={20}
          style={{ maxHeight: 560 }}
          contentContainerStyle={{ gap: 4 }}
          keyboardShouldPersistTaps="handled"
          renderSectionHeader={({ section }) => (
            <Text
              accessibilityRole="header"
              className="bg-[#161618] px-1 pb-1 pt-3 text-xs uppercase tracking-wide text-ink-40"
            >
              {section.title}
            </Text>
          )}
          renderItem={renderItem}
          ListEmptyComponent={
            <Text className="px-1 py-3 text-ink-50">
              No films match your search.
            </Text>
          }
        />
      </BottomSheet>
    </View>
  );
}
