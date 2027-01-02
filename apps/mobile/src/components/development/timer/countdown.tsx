import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ResultCard } from '@/components/result-card';
import { useAnnounceResult } from '@/hooks/use-announce-result';
import { timerAnnouncement } from '@/lib/announce-result';
import {
  agitationStateAt,
  agitationSummary,
  agitationWindows,
} from '@/lib/timer/agitation';
import type { TimerStage, TimerStatus } from '@/lib/timer/types';
import { SAFELIGHT } from '@/theme/safelight';
import { readoutText } from '@/theme/tokens';
import {
  useAccentColor,
  useModeColor,
  useSelectionTint,
} from '@/theme/use-phase-accent';
import {
  formatClock,
  formatFinishAt,
  formatTemp,
  stageDisplayName,
} from './format';

interface CountdownProps {
  stage: TimerStage | undefined;
  remainingSeconds: number;
  status: TimerStatus;
  /** 0..1 elapsed fraction of the current stage, for the progress bar. */
  progress: number;
  /** Seconds left across the current stage and every stage after it. */
  totalRemainingSeconds: number;
  /** The stage after the current one, if any — shown as a "what's next" hint. */
  nextStage: TimerStage | undefined;
}

const STATUS_HINT = new Map<TimerStatus, string>([
  ['idle', 'Ready'],
  ['paused', 'Paused'],
  ['completed', 'Process complete'],
]);

const TIMER_ANNOUNCE_DELAY_MS = 200;

/** The hero countdown card: stage name, big M:SS readout, and an animated bar. */
export function Countdown({
  stage,
  remainingSeconds,
  status,
  progress,
  totalRemainingSeconds,
  nextStage,
}: CountdownProps) {
  const fill = useSharedValue(progress);
  useEffect(() => {
    // Tween toward the new fraction so the bar glides between 250ms ticks.
    fill.value = withTiming(progress, { duration: 250 });
  }, [progress, fill]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.min(100, Math.max(0, fill.value * 100))}%`,
  }));

  const temp = stage ? formatTemp(stage.temperatureF) : null;
  const hint = STATUS_HINT.get(status);
  const completed = status === 'completed';
  const showTotals = status === 'running' || status === 'paused';

  const pattern = stage?.agitationPattern ?? null;
  const windows = useMemo(
    () =>
      stage && pattern ? agitationWindows(pattern, stage.durationSeconds) : [],
    [stage, pattern]
  );
  const elapsed = stage ? stage.durationSeconds - remainingSeconds : 0;
  const agitation = agitationStateAt(windows, elapsed);
  const agitatingNow =
    pattern !== null && agitation.agitating && status === 'running';
  const showNextAgitation =
    pattern !== null && !agitatingNow && agitation.nextWindowInSeconds != null;
  // Sooner than a calculator result: nobody is typing, and agitation is timed.
  useAnnounceResult(
    timerAnnouncement({
      status,
      stageName: stage ? stageDisplayName(stage) : null,
      agitating: pattern ? agitation.agitating : null,
    }),
    { delayMs: TIMER_ANNOUNCE_DELAY_MS }
  );
  const tint = useSelectionTint('teal');
  const teal = useAccentColor('teal');
  // Under safelight the track is an outline-level red and the fill the bright one.
  const trackColor = useModeColor('rgba(255,255,255,0.12)', SAFELIGHT.outline);

  // Pulse the AGITATE pill while a window is active so it can't be missed on a
  // counter in a dim room. Honors Reduce Motion — skip the loop, keep the pill
  // static (the announcement above still carries the a11y signal).
  const pulse = useSharedValue(1);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (agitatingNow && !reducedMotion) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 450 }),
          withTiming(1, { duration: 450 })
        ),
        -1
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1, { duration: 150 });
    }
  }, [agitatingNow, reducedMotion, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <ResultCard accent="teal">
      <View className="gap-3">
        <View className="flex-row flex-wrap items-center justify-between gap-x-3">
          <Text
            accessibilityRole="header"
            className="text-base font-semibold text-white"
          >
            {completed ? 'Done' : stage ? stageDisplayName(stage) : 'No stages'}
          </Text>
          {hint ? (
            <Text className="text-xs uppercase tracking-wide text-ink-40">
              {hint}
            </Text>
          ) : null}
        </View>

        <Text
          // One line that shrinks to fit: "1:02:30" must never break in two.
          // The digits start at 72pt, so 1.6 is as large as a phone is wide.
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          maxFontSizeMultiplier={1.6}
          style={[styles.readout, { color: teal }]}
          accessibilityLabel={`${formatClock(remainingSeconds)} remaining`}
        >
          {formatClock(remainingSeconds)}
        </Text>

        <View style={[styles.track, { backgroundColor: trackColor }]}>
          <Animated.View
            style={[styles.bar, { backgroundColor: teal }, barStyle]}
          />
        </View>

        {showTotals ? (
          <View className="flex-row flex-wrap justify-between gap-x-3 gap-y-1">
            <Text
              className="text-xs text-ink-40"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              Total left {formatClock(totalRemainingSeconds)} · finishes{' '}
              {
                // eslint-disable-next-line react-doctor/rendering-hydration-mismatch-time -- React Native has no server/client hydration step (Metro bundles JS for the device only); this re-renders every 250ms tick from the timer's wall-clock interval, so a fresh `new Date()` per render is intentional, not a mismatch risk.
                formatFinishAt(new Date(), totalRemainingSeconds)
              }
            </Text>
            <Text className="text-xs text-ink-40">
              {nextStage
                ? `Next: ${stageDisplayName(nextStage)}`
                : 'Last stage'}
            </Text>
          </View>
        ) : null}

        {agitatingNow ? (
          <Animated.View
            accessibilityLabel={`Agitate now, ${Math.ceil(agitation.windowRemainingSeconds)} seconds left`}
            className="flex-row items-center self-start rounded-full border px-3 py-1.5"
            style={[
              {
                backgroundColor: tint.backgroundColor,
                borderColor: tint.borderColor,
              },
              pulseStyle,
            ]}
          >
            <Text
              className="text-sm font-bold uppercase tracking-wide"
              style={{ color: tint.color }}
            >
              Agitate · {formatClock(agitation.windowRemainingSeconds)}
            </Text>
          </Animated.View>
        ) : showNextAgitation && agitation.nextWindowInSeconds != null ? (
          <Text className="text-sm text-ink-60">
            Next agitation in {formatClock(agitation.nextWindowInSeconds)}
          </Text>
        ) : !pattern && stage?.agitation ? (
          <Text className="text-sm text-ink-60">{stage.agitation}</Text>
        ) : null}

        {pattern ? (
          <Text className="text-xs text-ink-40">
            {agitationSummary(pattern)}
          </Text>
        ) : null}

        {temp ? <Text className="text-sm text-ink-50">{temp}</Text> : null}
      </View>
    </ResultCard>
  );
}

const styles = StyleSheet.create({
  readout: {
    alignSelf: 'center',
    fontSize: 72,
    fontWeight: '700',
    ...readoutText,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  bar: {
    height: 6,
    borderRadius: 3,
  },
});
