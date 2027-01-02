import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Surface } from '@/components/surface';
import type { RunProgress } from '@/lib/backup/backup-run';
import { progressText } from '@/lib/backup/backup-text';
import { usePhaseHue } from '@/theme/use-phase-accent';

interface BackupProgressProps {
  action: 'backup' | 'restore';
  progress: RunProgress;
  onCancel: () => void;
}

/** A running backup or restore: what it is doing, a bar, and Cancel. The bar is
 * one element for the screen reader, which reads the percentage when asked. */
export function BackupProgress({
  action,
  progress,
  onCancel,
}: BackupProgressProps) {
  const hue = usePhaseHue();
  const percent = Math.round(progress.fraction * 100);
  const text = progressText(action, progress.photosDone, progress.photosTotal);
  return (
    <Surface className="gap-4">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={text}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        className="gap-3"
      >
        <Text className="text-base text-white">{text}</Text>
        <View className="h-1.5 overflow-hidden rounded-full bg-surface">
          <View
            className="h-full rounded-full"
            style={{ width: `${percent}%`, backgroundColor: hue }}
          />
        </View>
      </View>
      <Text className="text-sm text-ink-60">
        Keep Dorkroom open until this is done.
      </Text>
      <Button label="Cancel" onPress={onCancel} />
    </Surface>
  );
}
