import { applyReciprocity } from '@dorkroom/logic';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { SafelightRoot } from '@/components/safelight/safelight-overlay';
import { ModalRoot } from '@/components/window/modal-root';
import {
  handleStepperAction,
  STEPPER_ACCESSIBILITY_ACTIONS,
} from '@/lib/stepper-a11y';
import { useAccentColor } from '@/theme/use-phase-accent';
import {
  axisTicks,
  buildCurve,
  type ChartPoint,
  computeChartLayout,
  gridLines,
  meteredAtX,
  scaleX,
  scaleY,
} from './chart-geometry';
import { useChartInk } from './chart-ink';

const PADDING = { top: 20, right: 18, bottom: 44, left: 52 };

/** How far along the axis one swipe up or down moves the marker, in points. */
const A11Y_STEP = 12;

interface ReciprocityChartModalProps {
  visible: boolean;
  onClose: () => void;
  originalTime: number;
  adjustedTime: number;
  factor: number;
  filmName: string;
  formatTime: (seconds: number) => string;
}

function toPath(points: ChartPoint[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

export function ReciprocityChartModal({
  visible,
  onClose,
  originalTime,
  adjustedTime,
  factor,
  filmName,
  formatTime,
}: ReciprocityChartModalProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ink = useChartInk();
  const yellow = useAccentColor('yellow');
  // null = follow the current calculation; a number = a dragged metered time.
  const [scrub, setScrub] = useState<number | null>(null);

  const chartW = width - 32;
  const chartH = Math.min(360, Math.round(width * 0.95));
  const layout = computeChartLayout({
    originalTime,
    adjustedTime,
    factor,
    width: chartW,
    height: chartH,
    padding: PADDING,
  });
  const curve = toPath(buildCurve(layout, factor, 120));
  const grid = gridLines(layout);
  const ticks = axisTicks(layout);
  const baseY = chartH - PADDING.bottom;

  const activeMetered = scrub ?? originalTime;
  const activeAdjusted = applyReciprocity(activeMetered, factor);
  const mx = scaleX(activeMetered, layout);
  const my = scaleY(activeAdjusted, layout);

  const close = () => {
    setScrub(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <ModalRoot>
        <SafelightRoot>
          <View
            accessibilityViewIsModal
            onAccessibilityEscape={close}
            className="flex-1 bg-[#0b0b0c]"
            style={{ paddingTop: insets.top }}
          >
            <View className="flex-row items-center justify-between gap-3 px-4 py-3">
              <Text
                accessibilityRole="header"
                className="flex-1 text-lg font-semibold text-white"
              >
                {filmName}
              </Text>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel="Close chart"
                className="min-h-touch min-w-touch items-center justify-center rounded-full border-hw border-line bg-surface"
              >
                <Text className="text-lg text-white">✕</Text>
              </Pressable>
            </View>

            <ScrollView alwaysBounceVertical={false}>
              <View className="mx-4 mb-4 rounded-2xl border-hw border-line bg-surface-dim px-4 py-3">
                <Text className="text-xs text-ink-50">
                  {scrub === null
                    ? 'Current exposure'
                    : 'Drag the chart to read'}
                </Text>
                <Text className="text-3xl font-bold" style={{ color: yellow }}>
                  {formatTime(activeAdjusted)}
                </Text>
                <Text className="text-sm text-ink-60">
                  metered {formatTime(activeMetered)} → adjusted{' '}
                  {formatTime(activeAdjusted)}
                </Text>
              </View>

              <View className="px-4">
                <View style={{ width: chartW, height: chartH }}>
                  <Svg
                    width={chartW}
                    height={chartH}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    {grid.x.map((x) => (
                      <Line
                        key={`gx-${x}`}
                        x1={x}
                        y1={PADDING.top}
                        x2={x}
                        y2={baseY}
                        {...ink.line(0.07)}
                      />
                    ))}
                    {grid.y.map((y) => (
                      <Line
                        key={`gy-${y}`}
                        x1={PADDING.left}
                        y1={y}
                        x2={chartW - PADDING.right}
                        y2={y}
                        {...ink.line(0.07)}
                      />
                    ))}

                    <Line
                      x1={PADDING.left}
                      y1={baseY}
                      x2={chartW - PADDING.right}
                      y2={baseY}
                      {...ink.line(0.25)}
                    />
                    <Line
                      x1={PADDING.left}
                      y1={PADDING.top}
                      x2={PADDING.left}
                      y2={baseY}
                      {...ink.line(0.25)}
                    />

                    {ticks.x.map((t) => (
                      <SvgText
                        key={`tx-${t.value}`}
                        x={t.px}
                        y={baseY + 16}
                        {...ink.tick()}
                        fontSize={10}
                        textAnchor="middle"
                      >
                        {t.value}
                      </SvgText>
                    ))}
                    {ticks.y.map((t) => (
                      <SvgText
                        key={`ty-${t.value}`}
                        x={PADDING.left - 6}
                        y={t.px + 3}
                        {...ink.tick()}
                        fontSize={10}
                        textAnchor="end"
                      >
                        {t.value}
                      </SvgText>
                    ))}

                    <Path
                      d={curve}
                      fill="none"
                      stroke={yellow}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    <Line
                      x1={mx}
                      y1={PADDING.top}
                      x2={mx}
                      y2={baseY}
                      {...ink.line(0.4)}
                      strokeDasharray="4 4"
                    />
                    <Circle
                      cx={mx}
                      cy={my}
                      r={6}
                      fill={yellow}
                      stroke="#0b0b0c"
                      strokeWidth={2}
                    />
                  </Svg>

                  <View
                    style={StyleSheet.absoluteFill}
                    accessible
                    accessibilityRole="adjustable"
                    accessibilityLabel="Reciprocity curve, metered time"
                    accessibilityValue={{
                      text: `${formatTime(activeMetered)}, adjusted ${formatTime(activeAdjusted)}`,
                    }}
                    accessibilityActions={[...STEPPER_ACCESSIBILITY_ACTIONS]}
                    onAccessibilityAction={(e) =>
                      handleStepperAction(
                        e.nativeEvent.actionName,
                        () => setScrub(meteredAtX(mx - A11Y_STEP, layout)),
                        () => setScrub(meteredAtX(mx + A11Y_STEP, layout))
                      )
                    }
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderGrant={(e) =>
                      setScrub(meteredAtX(e.nativeEvent.locationX, layout))
                    }
                    onResponderMove={(e) =>
                      setScrub(meteredAtX(e.nativeEvent.locationX, layout))
                    }
                  />
                </View>
                <Text className="mt-2 text-center text-xs text-ink-40">
                  Metered seconds: drag to read any exposure
                </Text>
              </View>
            </ScrollView>
          </View>
        </SafelightRoot>
      </ModalRoot>
    </Modal>
  );
}
