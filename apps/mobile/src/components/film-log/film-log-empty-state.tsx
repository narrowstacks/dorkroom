import { Text, View } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { Button } from '@/components/button';
import { INK } from '@/theme/ink';
import type { AppSymbolName } from '@/theme/symbols';
import { useDimInk, usePhaseHue } from '@/theme/use-phase-accent';

// The tab bar's own symbols, so the track reads as the tabs it points at.
const TRACK: { label: string; symbol: AppSymbolName }[] = [
  { label: 'Shoot', symbol: 'camera' },
  { label: 'Develop', symbol: 'flask' },
  { label: 'Print', symbol: 'photo.on.rectangle' },
];

/** Shoot, Develop and Print in a row, Shoot (where the roll starts) in hue.
 * One VoiceOver element. Wraps at large text sizes. */
function LifecycleTrack() {
  const hue = usePhaseHue();
  const dim = useDimInk(INK.icon);
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel="Shoot, then Develop, then Print"
      className="flex-row flex-wrap items-center justify-center gap-x-2 gap-y-1"
    >
      {TRACK.map((step, index) => {
        const ink = index === 0 ? hue : dim;
        return (
          <View key={step.label} className="flex-row items-center gap-2">
            {index > 0 ? (
              <AppSymbol name="chevron.right" size={11} tintColor={dim} />
            ) : null}
            <AppSymbol name={step.symbol} size={16} tintColor={ink} />
            <Text className="text-sm font-medium" style={{ color: ink }}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * The Film Log with no rolls: a glyph, "Load a roll", one sentence on how a
 * roll moves through the tabs, the lifecycle track, the screen's one
 * full-width commit, Restore for a log from another phone, and where the saved
 * cameras and lenses are.
 */
interface FirstRollEmptyStateProps {
  /** From `firstRollHint`: where the saved cameras and lenses are. */
  hint: string | null;
  onNewRoll: () => void;
  /** Someone with a new phone lands here: their log is in a backup. */
  onRestore: () => void;
}

export function FirstRollEmptyState({
  hint,
  onNewRoll,
  onRestore,
}: FirstRollEmptyStateProps) {
  const hue = usePhaseHue();
  return (
    <View className="items-center gap-5 px-4 pt-10">
      <AppSymbol name="book" size={44} tintColor={hue} />
      <View className="items-center gap-2">
        <Text
          accessibilityRole="header"
          className="text-center text-xl font-semibold text-white"
        >
          Load a roll
        </Text>
        <Text className="text-center text-base text-ink-60">
          Log frames from the Meter or by hand. The roll follows you to Develop
          and Print.
        </Text>
      </View>
      <LifecycleTrack />
      <View className="gap-3 self-stretch">
        <Button variant="commit" label="New roll" onPress={onNewRoll} />
        <Button label="Restore a backup" onPress={onRestore} />
      </View>
      {hint === null ? null : (
        <Text className="text-center text-sm text-ink-40">{hint}</Text>
      )}
    </View>
  );
}

interface NoMatchEmptyStateProps {
  message: string;
  onShowAll: () => void;
}

/** A filter that hides every roll: one line naming it, and the way back. */
export function NoMatchEmptyState({
  message,
  onShowAll,
}: NoMatchEmptyStateProps) {
  return (
    <View className="items-center gap-1 px-4 pt-10">
      <Text className="text-center text-base text-ink-60">{message}</Text>
      <Button variant="plain" label="Show all rolls" onPress={onShowAll} />
    </View>
  );
}
