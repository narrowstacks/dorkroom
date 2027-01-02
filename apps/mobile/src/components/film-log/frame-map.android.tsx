import { useImperativeHandle, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMeasurementUnit } from '@/hooks/use-measurement-unit';
import { plotFrames } from '@/lib/frame-plot';
import { TOUCH_TARGET } from '@/theme/touch-target';
import { useCommitStyle } from '@/theme/use-phase-accent';
import type { FrameMapProps } from './frame-map-props';

const PIN = 32;
/** From the box's edge to a pin's centre: a whole pin and its touch area. */
const INSET = 36;

/**
 * See `frame-map.tsx`. Android's roll map is a drawing: the frames' spots to
 * scale on a plain ground, north up, with a scale bar. It needs no Google key,
 * fetches nothing and follows safelight mode; "Open in Maps" on a frame hands
 * that one place to the phone's own maps app.
 */
export function FrameMap({
  points,
  selectedId,
  height,
  onSelect,
  ref,
}: FrameMapProps) {
  useImperativeHandle(ref, () => ({ clearSelection: () => {} }), []);
  const [unit] = useMeasurementUnit();
  const [width, setWidth] = useState(0);
  const commit = useCommitStyle();
  const plot = useMemo(
    () => plotFrames(points, { width, height }, INSET, unit === 'imperial'),
    [points, width, height, unit]
  );
  const byId = useMemo(
    () => new Map(points.map((point) => [point.id, point])),
    [points]
  );
  return (
    <View
      className="overflow-hidden rounded-2xl border-hw border-line bg-surface-inset"
      style={{ height }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {[1, 2, 3].map((line) => (
        <View
          key={`h${line}`}
          className="absolute h-px bg-edge"
          style={{ left: 0, right: 0, top: (height * line) / 4 }}
        />
      ))}
      {[1, 2, 3].map((line) => (
        <View
          key={`v${line}`}
          className="absolute w-px bg-edge"
          style={{ top: 0, bottom: 0, left: (width * line) / 4 }}
        />
      ))}
      {plot.pins.map((pin) => {
        const point = byId.get(pin.id);
        if (!point) return null;
        const selected = pin.id === selectedId;
        return (
          <Pressable
            key={pin.id}
            onPress={() => onSelect(pin.id)}
            accessibilityRole="button"
            accessibilityLabel={point.title}
            accessibilityHint="Shows this spot"
            accessibilityState={{ selected }}
            className="absolute items-center justify-center active:opacity-70"
            // A full-size target around the smaller pin that is drawn.
            style={{
              width: TOUCH_TARGET,
              height: TOUCH_TARGET,
              left: pin.x - TOUCH_TARGET / 2,
              top: pin.y - TOUCH_TARGET / 2,
              zIndex: selected ? 1 : 0,
            }}
          >
            <View
              className={`items-center justify-center rounded-full ${
                selected ? 'border-2 border-white' : ''
              }`}
              style={[commit.fill, { width: PIN, height: PIN }]}
            >
              <Text
                // Two letters in a fixed 32dp pin; the title is in its label
                // and in the card a tap opens.
                allowFontScaling={false}
                className="text-xs font-bold"
                style={{ color: commit.ink }}
              >
                {point.monogram}
              </Text>
            </View>
          </Pressable>
        );
      })}
      <Text
        className="absolute right-3 top-2 text-xs font-semibold text-ink-60"
        maxFontSizeMultiplier={1.3}
        accessibilityLabel="North is up"
      >
        ↑ N
      </Text>
      {plot.scaleBar ? (
        <View
          className="absolute bottom-2 left-3 gap-1"
          pointerEvents="none"
          accessible
          accessibilityLabel={`Scale: the bar is ${plot.scaleBar.label}`}
        >
          <Text className="text-xs text-ink-60" maxFontSizeMultiplier={1.3}>
            {plot.scaleBar.label}
          </Text>
          <View
            className="h-1 border-x border-b border-edge-strong"
            style={{ width: plot.scaleBar.length }}
          />
        </View>
      ) : null}
    </View>
  );
}
