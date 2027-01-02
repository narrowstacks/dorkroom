import { ChevronDown, X } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { ResponsiveRow } from '@/components/responsive-row';
import { useLineLimit } from '@/hooks/use-line-limit';
import { INK } from '@/theme/ink';
import { useDimInk, useSelectionTint } from '@/theme/use-phase-accent';

export interface FilmDeveloperBarProps {
  /** e.g. "Kodak Tri-X 400"; null = no selection. */
  filmLabel: string | null;
  /** e.g. "Kodak D-76"; null = no selection. */
  developerLabel: string | null;
  onPressFilm: () => void;
  onPressDeveloper: () => void;
  onClearFilm: () => void;
  onClearDeveloper: () => void;
}

/**
 * Always-visible Film / Developer selectors above the recipe list — the two
 * most important selections get top billing instead of being buried in the
 * Sort & filter sheet. Each cell opens the matching OptionPickerSheet; a
 * selected cell shows a clear (X) button instead of the chevron.
 */
export function FilmDeveloperBar({
  filmLabel,
  developerLabel,
  onPressFilm,
  onPressDeveloper,
  onClearFilm,
  onClearDeveloper,
}: FilmDeveloperBarProps) {
  return (
    <ResponsiveRow>
      <BarCell
        eyebrow="Film"
        label={filmLabel}
        placeholder="All films"
        onPress={onPressFilm}
        onClear={onClearFilm}
        clearAccessibilityLabel="Clear film"
      />
      <BarCell
        eyebrow="Developer"
        label={developerLabel}
        placeholder="All developers"
        onPress={onPressDeveloper}
        onClear={onClearDeveloper}
        clearAccessibilityLabel="Clear developer"
      />
    </ResponsiveRow>
  );
}

function BarCell({
  eyebrow,
  label,
  placeholder,
  onPress,
  onClear,
  clearAccessibilityLabel,
}: {
  eyebrow: string;
  label: string | null;
  placeholder: string;
  onPress: () => void;
  onClear: () => void;
  clearAccessibilityLabel: string;
}) {
  const selected = label !== null;
  const tint = useSelectionTint('teal');
  const chevronColor = useDimInk(INK.icon);
  const lines = useLineLimit(1);

  return (
    <View
      className={`flex-row items-center rounded-xl ${
        selected ? '' : 'border-hw border-line bg-surface'
      }`}
      style={
        selected
          ? {
              backgroundColor: tint.backgroundColor,
              borderWidth: 1,
              borderColor: tint.borderColor,
            }
          : undefined
      }
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${eyebrow}: ${label ?? placeholder}`}
        className="min-h-touch flex-1 flex-row items-center gap-2 py-3 pl-4 pr-1"
      >
        <View className="min-w-0 flex-1">
          <Text className="text-xs uppercase tracking-wide text-ink-40">
            {eyebrow}
          </Text>
          <Text
            className={selected ? 'text-base' : 'text-base text-ink-70'}
            style={
              selected ? { color: tint.color, fontWeight: '600' } : undefined
            }
            numberOfLines={lines}
          >
            {label ?? placeholder}
          </Text>
        </View>
        {selected ? null : (
          <View className="pr-3">
            <ChevronDown size={14} color={chevronColor} />
          </View>
        )}
      </Pressable>
      {selected ? (
        <Pressable
          onPress={onClear}
          accessibilityRole="button"
          accessibilityLabel={clearAccessibilityLabel}
          className="min-h-touch min-w-touch items-center justify-center self-stretch"
        >
          <X size={14} color={tint.color} />
        </Pressable>
      ) : null}
    </View>
  );
}
