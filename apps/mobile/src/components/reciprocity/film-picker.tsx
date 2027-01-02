import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { PickerChevron } from '@/components/picker-chevron';
import { usePhaseHue } from '@/theme/use-phase-accent';

interface FilmPickerProps {
  films: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
}

interface FilmRowProps {
  film: { label: string; value: string };
  isSelected: boolean;
  onSelect: (value: string) => void;
}

const SELECTED_STATE = { selected: true } as const;
const UNSELECTED_STATE = { selected: false } as const;

function FilmRow({ film, isSelected, onSelect }: FilmRowProps) {
  const handlePress = useCallback(
    () => onSelect(film.value),
    [film.value, onSelect]
  );
  const hue = usePhaseHue();
  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={isSelected ? SELECTED_STATE : UNSELECTED_STATE}
      className="min-h-touch flex-row items-center justify-between gap-3 py-3"
    >
      <Text
        className={`flex-1 ${isSelected ? 'font-semibold' : 'text-white'}`}
        style={isSelected ? { color: hue } : undefined}
      >
        {film.label}
      </Text>
      {isSelected ? <Text style={{ color: hue }}>✓</Text> : null}
    </Pressable>
  );
}

export function FilmPicker({ films, value, onChange }: FilmPickerProps) {
  const [open, setOpen] = useState(false);
  const selected = films.find((f) => f.value === value);

  const handleSelect = useCallback(
    (filmValue: string) => {
      onChange(filmValue);
      setOpen(false);
    },
    [onChange]
  );

  const renderItem = useCallback(
    ({ item: film }: { item: { label: string; value: string } }) => (
      <FilmRow
        film={film}
        isSelected={film.value === value}
        onSelect={handleSelect}
      />
    ),
    [value, handleSelect]
  );

  return (
    <View className="gap-1">
      <Text className="text-sm text-ink-60">Film</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Film: ${selected?.label ?? 'Select film'}`}
        className="min-h-touch flex-row items-center justify-between gap-3 rounded-xl border-hw border-line bg-surface px-4 py-3"
      >
        <Text className="flex-1 text-base text-white">
          {selected?.label ?? 'Select film'}
        </Text>
        <PickerChevron />
      </Pressable>
      <BottomSheet
        visible={open}
        title="Select film"
        onClose={() => setOpen(false)}
      >
        <FlatList
          style={{ maxHeight: 360 }}
          data={films}
          keyExtractor={(film) => film.value}
          renderItem={renderItem}
        />
      </BottomSheet>
    </View>
  );
}
