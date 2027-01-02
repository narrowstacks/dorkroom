// A roll's located frames on a map (`FrameMap`: Apple Maps, or a drawing to
// scale on Android), with the same frames as a list below for screen readers
// and for anyone who would rather read than pan. The route takes
// only the roll id; coordinates are read from the film log here and go nowhere
// but the map view and the list.
//
// On iOS, opening the map makes MapKit fetch tiles from Apple for the region in view.
// The app itself sends no coordinates anywhere. The map never shows the user's
// own location, so it asks for no permission.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FrameMap } from '@/components/film-log/frame-map';
import type { FrameMapHandle } from '@/components/film-log/frame-map-props';
import { OpenInMaps } from '@/components/film-log/open-in-maps';
import { GradientBackground } from '@/components/gradient-background';
import { NeutralButton } from '@/components/neutral-button';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { SectionLabel } from '@/components/section-label';
import { Surface } from '@/components/surface';
import { groupRowClassName } from '@/components/surface-style';
import { useRoll } from '@/hooks/use-film-log';
import { useHeaderClearance } from '@/hooks/use-header-clearance';
import { useKeyboardOffset } from '@/hooks/use-keyboard-offset';
import {
  type FramePoint,
  framePoints,
  type LocatedFrame,
  locatedFrameLabel,
  locatedFrames,
  locatedFrameTitle,
  selectedPoint,
} from '@/lib/frame-map-items';
import { frameMapView, MAP_NEEDS_BUILD } from '@/lib/frame-map-native';
import { frameNumberLabel } from '@/lib/frame-row-text';
import { hasRollMap, ROLL_MAP_DIMS } from '@/lib/roll-map-support';
import { usePhaseHue } from '@/theme/use-phase-accent';

/** The map's share of the window height, and its bounds in points. The map
 * keeps one height for the whole visit, whatever is selected. */
const MAP_SHARE = 0.36;
const MAP_MIN_HEIGHT = 220;
const MAP_MAX_HEIGHT = 440;
/** In a very short window the map gives way down to this, so a card still
 * has its minimum room. */
const MAP_FLOOR_HEIGHT = 160;
/** The card's frames always get at least this much height to scroll in. */
const CARD_MIN_FRAMES_HEIGHT = 96;
/** The card's vertical padding (`compact`) plus the gap under its header. */
const CARD_CHROME = 12 * 2 + 12;
const HEADER_MAX_FONT_SCALE = 2;
/** A header at twice its size (taller than Close's touch target), the chrome and the minimum frames height. */
const CARD_MIN_HEIGHT = 56 + CARD_CHROME + CARD_MIN_FRAMES_HEIGHT;
/** Space between the map and the card, and under the card. */
const GAP = 12;

/**
 * The map's one height for the visit: a share of the window within bounds,
 * lowered in a very short window so the card's minimum still fits above the
 * tab bar. It depends on the window only, never on what the card measures.
 */
function mapHeightFor(windowHeight: number, top: number, bottom: number) {
  const preferred = Math.min(
    MAP_MAX_HEIGHT,
    Math.max(MAP_MIN_HEIGHT, Math.round(windowHeight * MAP_SHARE))
  );
  const leaveForCard = windowHeight - top - bottom - 2 * GAP - CARD_MIN_HEIGHT;
  return Math.max(MAP_FLOOR_HEIGHT, Math.min(preferred, leaveForCard));
}

function openFrame(rollId: string, shotId: string) {
  router.push(`/shoot/film-log/shot?rollId=${rollId}&shotId=${shotId}`);
}

function Notice({ children }: { children: ReactNode }) {
  return <Surface className="gap-3">{children}</Surface>;
}

interface SelectedPointProps {
  point: FramePoint;
  hue: string;
  /** The height the whole card may take before it reaches the tab bar. */
  room: number;
  onOpen: (shotId: string) => void;
  onClose: () => void;
}

interface PointFrameProps {
  frame: LocatedFrame;
  showNumber: boolean;
  onOpen: (shotId: string) => void;
}

function PointFrame({ frame, showNumber, onOpen }: PointFrameProps) {
  return (
    <View className="gap-1">
      {showNumber ? (
        <Text className="text-base font-semibold text-white">
          Frame {frame.frameNumber}
        </Text>
      ) : null}
      {locatedFrameTitle(frame) ? (
        <Text className="text-base text-white">{locatedFrameTitle(frame)}</Text>
      ) : null}
      <Text className="text-sm text-ink-60">
        {frame.coordinatesText}
        {frame.accuracyText ? ` (${frame.accuracyText})` : ''}
      </Text>
      <NeutralButton
        label="Edit frame"
        onPress={() => onOpen(frame.shotId)}
        accessibilityLabel={`Edit frame ${frame.frameNumber}`}
      />
      <OpenInMaps frame={frame} />
    </View>
  );
}

/** Every frame at the tapped pin, each with its own "Edit frame". */
function SelectedPoint({
  point,
  hue,
  room,
  onOpen,
  onClose,
}: SelectedPointProps) {
  const several = point.frames.length > 1;
  const [headerHeight, setHeaderHeight] = useState(0);
  const maxHeight = Math.max(
    CARD_MIN_FRAMES_HEIGHT,
    room - headerHeight - CARD_CHROME
  );
  const renderFrame = useCallback(
    ({ item }: { item: LocatedFrame }) => (
      <PointFrame frame={item} showNumber={several} onOpen={onOpen} />
    ),
    [several, onOpen]
  );
  // The title and Close stay put while the frames scroll under them, in what
  // is left above the tab bar. Their text is capped at twice its size so the
  // largest Dynamic Type leaves room for the frames.
  return (
    <Surface compact className="gap-3">
      <View
        className="flex-row items-center justify-between gap-3"
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
      >
        <Text
          className="flex-1 text-lg font-semibold"
          style={{ color: hue }}
          accessibilityRole="header"
          maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
        >
          {point.title}
        </Text>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          className="min-h-touch min-w-touch items-end justify-center"
        >
          <Text
            className="text-base text-ink-70"
            maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
          >
            Close
          </Text>
        </Pressable>
      </View>
      <FlatList
        style={{ maxHeight }}
        contentContainerStyle={{ gap: 12 }}
        data={point.frames}
        keyExtractor={(frame) => frame.shotId}
        renderItem={renderFrame}
      />
    </Surface>
  );
}

export function RollMapScreen() {
  const hue = usePhaseHue();
  const { on: safelight } = useSafelight();
  const { rollId } = useLocalSearchParams<{ rollId: string }>();
  const roll = useRoll(rollId);
  const [showInSafelight, setShowInSafelight] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapRef = useRef<FrameMapHandle>(null);
  // The map may keep a selection of its own: clear it too.
  // The screen never moves the camera after the opening fit, and the map
  // never changes size, so a tapped pin stays where it is.
  const clearSelection = useCallback(() => {
    setSelectedId(null);
    mapRef.current?.clearSelection();
  }, []);
  const top = useHeaderClearance(12);
  const { height: windowHeight } = useWindowDimensions();
  // Inside a tab, the bottom inset includes the tab bar on iOS. On Android the
  // screen ends above the bar, which the offset counts.
  const insets = useSafeAreaInsets();
  const bottom = insets.bottom + useKeyboardOffset();

  const frames = useMemo(() => locatedFrames(roll?.shots ?? []), [roll]);
  const points = useMemo(() => framePoints(frames), [frames]);
  const mapHeight = mapHeightFor(windowHeight, top, bottom);

  // A selected point can vanish while the map is under the shot form (its
  // last frame deleted or moved). The card then has nothing to show; clear the
  // native selection as well, or that pin would be dead to taps.
  const selected = selectedPoint(points, selectedId);
  const selectionGone = selectedId !== null && selected === undefined;
  useFocusEffect(
    useCallback(() => {
      if (selectionGone) clearSelection();
    }, [selectionGone, clearSelection])
  );

  const onOpenFrame = useCallback(
    (shotId: string) => {
      if (roll) openFrame(roll.id, shotId);
    },
    [roll]
  );

  const renderFrame = useCallback(
    ({ item, index }: { item: LocatedFrame; index: number }) => (
      <Pressable
        onPress={() => roll && openFrame(roll.id, item.shotId)}
        accessibilityRole="button"
        accessibilityLabel={locatedFrameLabel(item)}
        accessibilityHint="Opens the frame"
        className={`${groupRowClassName(index, frames.length)} active:opacity-70`}
      >
        <View className="min-h-touch flex-row items-center gap-3 px-4 py-3">
          <Text
            className="min-w-[42px] text-lg font-semibold tabular-nums"
            style={{ color: hue }}
          >
            {/* The roll page's edge number, "07". */}
            {frameNumberLabel(item.frameNumber)}
          </Text>
          <View className="flex-1 gap-0.5">
            {locatedFrameTitle(item) ? (
              <Text className="text-base text-white">
                {locatedFrameTitle(item)}
              </Text>
            ) : null}
            <Text className="text-sm text-ink-60">
              {item.coordinatesText}
              {item.accuracyText ? ` (${item.accuracyText})` : ''}
            </Text>
          </View>
        </View>
      </Pressable>
    ),
    [hue, roll, frames.length]
  );

  if (!roll) {
    return (
      <View className="flex-1 items-center justify-center bg-[#0b0b0c]">
        <Text className="text-ink-60">Roll not found.</Text>
      </View>
    );
  }

  const cardRoom = windowHeight - top - mapHeight - bottom - 2 * GAP;
  const unlocated = roll.shots.length - frames.length;

  // The map is pinned above the list; a notice in its place scrolls with the
  // list instead, so large Dynamic Type can never push it off the screen.
  let notice: ReactNode = null;
  let map: ReactNode = null;
  const view = frameMapView({
    hasLocations: frames.length > 0,
    hasMap: hasRollMap(),
    safelight: safelight && !ROLL_MAP_DIMS,
    showInSafelight,
  });
  if (view === 'no-locations') {
    notice = (
      <Notice>
        <Text className="text-base text-white">
          No frame on this roll has a location.
        </Text>
      </Notice>
    );
  } else if (view === 'needs-build') {
    notice = (
      <Notice>
        <Text className="text-base text-white">{MAP_NEEDS_BUILD}</Text>
        <Text className="text-sm text-ink-60">
          The frames are listed below.
        </Text>
      </Notice>
    );
  } else if (view === 'safelight') {
    notice = (
      <Notice>
        <Text className="text-base text-white">
          The map is hidden in Safelight mode.
        </Text>
        <Text className="text-sm text-ink-60">
          Apple Maps draws at full brightness. Safelight mode turns it red but
          cannot dim it.
        </Text>
        <NeutralButton
          label="Show map anyway"
          onPress={() => setShowInSafelight(true)}
        />
      </Notice>
    );
  } else {
    map = (
      <FrameMap
        frames={frames}
        points={points}
        selectedId={selectedId}
        height={mapHeight}
        tint={hue}
        onSelect={setSelectedId}
        ref={mapRef}
      />
    );
  }

  return (
    <View className="flex-1">
      <GradientBackground />
      {map ? (
        // The map and the tapped pin's card are pinned; while a card is open
        // it takes the room down to the tab bar in place of the list.
        <View style={{ paddingTop: top, paddingHorizontal: 16, gap: GAP }}>
          {map}
          {selected ? (
            <SelectedPoint
              key={selected.id}
              point={selected}
              hue={hue}
              room={cardRoom}
              onOpen={onOpenFrame}
              onClose={clearSelection}
            />
          ) : null}
        </View>
      ) : null}
      {selected && map ? null : (
        <FlatList
          className="flex-1"
          // With no map above it the list starts at the top of the screen, and
          // only iOS insets it for the header.
          style={Platform.OS === 'android' && !map ? { marginTop: top } : null}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ padding: 16 }}
          data={frames}
          keyExtractor={(frame) => frame.shotId}
          ListHeaderComponent={
            <View className="gap-3 pb-3">
              {notice}
              <SectionLabel>Frames with a location</SectionLabel>
            </View>
          }
          ListFooterComponent={
            unlocated > 0 ? (
              <Text className="px-2 py-2 text-sm text-ink-50">
                {unlocated === 1
                  ? '1 frame has no location.'
                  : `${unlocated} frames have no location.`}
              </Text>
            ) : null
          }
          renderItem={renderFrame}
        />
      )}
    </View>
  );
}
