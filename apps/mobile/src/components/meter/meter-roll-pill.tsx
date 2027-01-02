import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { BottomSheet } from '@/components/bottom-sheet';
import { GlassPill } from '@/components/meter/glass-pill';
import { METER_MAX_FONT_SCALE } from '@/components/meter/over-video';
import { NeutralButton } from '@/components/neutral-button';
import { ScalingText } from '@/components/scaling-text';
import { useLineLimit } from '@/hooks/use-line-limit';
import { useMeterRoll } from '@/hooks/use-meter-roll';
import {
  frameCountDisplay,
  joinFacts,
  rollLabel,
} from '@/lib/film-log-options';
import { TOUCH_TARGET } from '@/theme/touch-target';
import { selectableRowStyle, useSelectionTint } from '@/theme/use-phase-accent';

/** Top-of-meter pill showing which roll captures log to; tap to pick another. */
export function MeterRollPill() {
  const { roll, activeRolls, setRoll } = useMeterRoll();
  const [open, setOpen] = useState(false);
  const lines = useLineLimit(1);
  const tint = useSelectionTint();
  const label = roll ? rollLabel(roll) : 'No roll in the camera';

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Logging to ${label}`}
        accessibilityHint="Changes the roll"
        style={{ minHeight: TOUCH_TARGET }}
      >
        <GlassPill style={styles.pill}>
          <AppSymbol name="book.fill" size={15} tintColor="#ffffff" />
          <ScalingText
            maxFontSizeMultiplier={METER_MAX_FONT_SCALE}
            style={styles.pillText}
            numberOfLines={lines}
          >
            {label}
          </ScalingText>
          <AppSymbol
            name="chevron.down"
            size={11}
            tintColor="rgba(255,255,255,0.7)"
          />
        </GlassPill>
      </Pressable>

      <BottomSheet
        visible={open}
        title="Log to roll"
        onClose={() => setOpen(false)}
      >
        <View className="gap-2">
          {activeRolls.length === 0 ? (
            <>
              <ScalingText className="text-ink-60">
                No roll in the camera. Start one to log shots from the meter.
              </ScalingText>
              <NeutralButton
                onPress={() => {
                  setOpen(false);
                  router.push('/shoot/film-log/roll-form');
                }}
                label="Start a roll"
              />
            </>
          ) : (
            activeRolls.map((r) => {
              const selected = r.id === roll?.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => {
                    setRoll(r.id);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className="min-h-touch rounded-xl border px-4 py-3"
                  style={selectableRowStyle(tint, selected)}
                >
                  <ScalingText className="text-base text-white">
                    {rollLabel(r)}
                  </ScalingText>
                  <ScalingText className="text-sm text-ink-50">
                    {joinFacts([
                      r.filmStockName?.trim() || 'No film',
                      frameCountDisplay(r.shots.length),
                    ])}
                  </ScalingText>
                </Pressable>
              );
            })
          )}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: { gap: 6, maxWidth: 240 },
  pillText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
});
