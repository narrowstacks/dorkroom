import { METER_MAX_SHUTTER_SPEED, useLightMeterSolver } from '@dorkroom/logic';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CameraPhotoOutput } from 'react-native-vision-camera';
import { Camera, usePhotoOutput } from 'react-native-vision-camera';
import { activateProps } from '@/components/accessibility-activate';
import { AppSymbol } from '@/components/app-symbol';
import { BlurPanel } from '@/components/meter/blur-panel';
import { CustomIsoSheet } from '@/components/meter/custom-iso-sheet';
import { GlassPill } from '@/components/meter/glass-pill';
import { MeterCaptureControls } from '@/components/meter/meter-capture-controls';
import { shutterClearance } from '@/components/meter/meter-layout';
import { MeterNextStep } from '@/components/meter/meter-next-step';
import {
  MeterReadout,
  type ScrubField,
} from '@/components/meter/meter-readout';
import { MeterRollPill } from '@/components/meter/meter-roll-pill';
import { MeterSettingsSheet } from '@/components/meter/meter-settings-sheet';
import { MeterToast } from '@/components/meter/meter-toast';
import {
  MatrixMeteringIcon,
  SpotMeteringIcon,
} from '@/components/meter/metering-icons';
import { METER_MAX_FONT_SCALE } from '@/components/meter/over-video';
import { PermissionFallback } from '@/components/meter/permission-fallback';
import {
  meterPillMaxWidth,
  TOP_STACK_MARGIN,
} from '@/components/meter/pill-width';
import { Reticle, RETICLE_SIZE } from '@/components/meter/reticle';
import { ScrubOverlay } from '@/components/meter/scrub-overlay';
import { SegmentedPill } from '@/components/meter/segmented-pill';
import { useDragOffset } from '@/components/meter/use-drag-offset';
import { useCalibration } from '@/hooks/use-calibration';
import type { CameraAccess } from '@/hooks/use-camera-access';
import { useCameraMeter } from '@/hooks/use-camera-meter';
import { useHeaderClearance } from '@/hooks/use-header-clearance';
import { useMeterCapture } from '@/hooks/use-meter-capture';
import { useMeterIsoLock } from '@/hooks/use-meter-iso-lock';
import { useMeterRoll } from '@/hooks/use-meter-roll';
import {
  type SelectorTarget,
  useMeterScrubFields,
} from '@/hooks/use-meter-scrub-fields';
import { useShutterFlash } from '@/hooks/use-shutter-flash';
import { useToast } from '@/hooks/use-toast';
import { useLinkFilmLog } from '@/lib/meter-film-log-link';
import { meterStatusText } from '@/lib/meter-reading';
import { getMeterSettings, setMeterSettings } from '@/lib/meter-settings';
import { meterShutterForLink, reciprocityStep } from '@/lib/next-step';
import { openToolPath } from '@/lib/open-tool-path';
import { TOUCH_TARGET } from '@/theme/touch-target';

// Clearance for the translucent native tab bar so bottom controls stay tappable
// while the readout still sits snug above it (no dead gap).
const TAB_BAR_CLEARANCE = 24;

type MeteringMode = 'matrix' | 'spot';
const MODE_OPTIONS = [
  {
    label: 'Matrix',
    value: 'matrix' as const,
    renderIcon: (p: { color: string; size: number }) => (
      <MatrixMeteringIcon {...p} />
    ),
  },
  {
    label: 'Spot',
    value: 'spot' as const,
    renderIcon: (p: { color: string; size: number }) => (
      <SpotMeteringIcon {...p} />
    ),
  },
];

// --- Sub-components ---

interface MeterTopControlsProps {
  top: number;
  rollIso: number | undefined;
  isoLocked: boolean;
  toggleLock: () => void;
  linkFilmLog: boolean;
  onOpenSettings: () => void;
  /** The Reciprocity link, under the gear; null shows none. */
  nextStep: {
    label: string;
    accessibilityLabel: string;
    onPress: () => void;
  } | null;
}

function MeterTopControls({
  top,
  rollIso,
  isoLocked,
  toggleLock,
  linkFilmLog,
  onOpenSettings,
  nextStep,
}: MeterTopControlsProps) {
  const { width } = useWindowDimensions();
  // The right stack's measured width (undefined until the first layout: no
  // pill yet; 0 when measured and empty), so the Reciprocity pill never reaches it.
  const [rightStackWidth, setRightStackWidth] = useState<number | undefined>(
    undefined
  );
  const pillMaxWidth = meterPillMaxWidth({
    windowWidth: width,
    rightStackWidth,
  });
  return (
    <>
      {/* Settings gear, top-left — opens the meter-specific settings popup
          (calibration, etc.) and balances the right-hand control stack. */}
      <View pointerEvents="box-none" style={[styles.topLeftStack, { top }]}>
        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="Meter settings"
        >
          <GlassPill style={styles.settingsButton}>
            <AppSymbol name="gearshape" size={18} tintColor="#ffffff" />
          </GlassPill>
        </Pressable>
        {nextStep && pillMaxWidth !== null ? (
          <MeterNextStep
            label={nextStep.label}
            accessibilityLabel={nextStep.accessibilityLabel}
            onPress={nextStep.onPress}
            maxWidth={pillMaxWidth}
          />
        ) : null}
      </View>
      {/* Roll + EI lock, top-right. */}
      <View
        pointerEvents="box-none"
        style={[styles.topControlStack, { top }]}
        onLayout={(e) => setRightStackWidth(e.nativeEvent.layout.width)}
      >
        {rollIso != null ? (
          <Pressable
            onPress={toggleLock}
            accessibilityRole="button"
            accessibilityState={{ selected: isoLocked }}
            accessibilityLabel={
              isoLocked
                ? `ISO locked to roll EI ${rollIso}. Tap to unlock.`
                : `ISO unlocked. Tap to lock to roll EI ${rollIso}.`
            }
          >
            <GlassPill style={styles.isoPill}>
              <AppSymbol
                name={isoLocked ? 'lock.fill' : 'lock.open.fill'}
                size={15}
                tintColor={isoLocked ? '#facc15' : '#ffffff'}
              />
              <Text
                maxFontSizeMultiplier={METER_MAX_FONT_SCALE}
                style={[
                  styles.logButtonText,
                  isoLocked && styles.logButtonTextLocked,
                ]}
              >
                {`EI ${rollIso}`}
              </Text>
            </GlassPill>
          </Pressable>
        ) : null}
        {linkFilmLog ? <MeterRollPill /> : null}
      </View>
    </>
  );
}

interface MeterBottomControlsProps {
  bottom: number;
  scrub: { target: SelectorTarget; baseIndex: number } | null;
  fields: ReturnType<typeof useMeterScrubFields>;
  meteringMode: MeteringMode;
  onModeChange: (mode: MeteringMode) => void;
  dragY: ReturnType<typeof useDragOffset>;
  ev: number | null;
  /** Why there is no EV, when the screen should say so. */
  evNote: string | null;
  outOfRange: boolean;
  onScrubStart: (target: SelectorTarget, baseIndex: number) => void;
  onScrubEnd: () => void;
  onScrubTapHint: () => void;
}

function MeterBottomControls({
  bottom,
  scrub,
  fields,
  meteringMode,
  onModeChange,
  dragY,
  ev,
  evNote,
  outOfRange,
  onScrubStart,
  onScrubEnd,
  onScrubTapHint,
}: MeterBottomControlsProps) {
  return (
    /* Above the readout: the live scrub ruler (while dragging) or the
       matrix/spot toggle, pinned bottom-right when idle. */
    <View pointerEvents="box-none" style={[styles.bottomStack, { bottom }]}>
      <View
        style={[
          styles.bottomControlSlot,
          scrub ? styles.bottomControlScrub : styles.bottomControlToggle,
        ]}
      >
        {scrub ? (
          <ScrubOverlay
            field={fields[scrub.target]}
            baseIndex={scrub.baseIndex}
            dragY={dragY}
          />
        ) : (
          <SegmentedPill
            options={MODE_OPTIONS}
            value={meteringMode}
            onChange={onModeChange}
            accessibilityLabel="Matrix or spot metering"
          />
        )}
      </View>
      <BlurPanel style={styles.resultsPanel}>
        <MeterReadout
          ev={ev}
          evNote={evNote}
          aperture={fields.aperture}
          shutter={fields.shutter}
          iso={fields.iso}
          outOfRange={outOfRange}
          dragY={dragY}
          onScrubStart={onScrubStart}
          onScrubEnd={onScrubEnd}
          onTapHint={onScrubTapHint}
        />
      </BlurPanel>
    </View>
  );
}

interface MeterPreviewProps {
  meter: ReturnType<typeof useCameraMeter>;
  device: NonNullable<CameraAccess['device']>;
  photoOutput: CameraPhotoOutput;
  onSpot: (point: { x: number; y: number }) => void;
  /** Meters the middle of the picture, for input that has no place on it. */
  onCentre: () => void;
}

/** The full-screen viewfinder. A tap meters the spot under it. */
function MeterPreview({
  meter,
  device,
  photoOutput,
  onSpot,
  onCentre,
}: MeterPreviewProps) {
  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={(e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        // A key press has no place on the screen.
        if (Number.isFinite(x) && Number.isFinite(y)) onSpot({ x, y });
        else onCentre();
      }}
      accessibilityRole="button"
      accessibilityLabel="Camera preview"
      accessibilityHint="Meters the spot in the middle of the picture"
      // A screen reader cannot aim a tap, so it always gets the centre.
      {...activateProps(onCentre)}
    >
      <Camera
        ref={meter.cameraRef}
        style={StyleSheet.absoluteFill}
        device={device}
        // Android only: the default draws on its own surface, which the
        // Safelight overlay cannot turn red.
        implementationMode="compatible"
        isActive={meter.isActive}
        onPreviewStarted={meter.onPreviewStarted}
        outputs={[photoOutput]}
      />
    </Pressable>
  );
}

/** In place of the viewfinder while there is no camera to show. */
function MeterUnavailable({ access }: { access: CameraAccess }) {
  // First, so a phone without a back camera is not asked for access to one.
  if (access.noCamera) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>This device has no back camera.</Text>
      </View>
    );
  }
  if (!access.hasPermission) {
    return (
      <PermissionFallback
        canRequest={access.canRequestPermission}
        onRequest={access.requestPermission}
      />
    );
  }
  // The phone is still listing its cameras.
  return <View style={styles.center} />;
}

/** A setting as measured: a solved value without a light reading is not one. */
function measuredValue(
  field: ScrubField,
  ev: number | null
): number | undefined {
  return field.calculated && ev === null ? undefined : field.value;
}

// --- Main screen ---

export function MeterScreen() {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  // The viewfinder is full-bleed under a transparent native header (Back,
  // title), so the top controls start below the header, not the status bar.
  const topControlsTop = useHeaderClearance(10);
  const { offset: calibrationOffset, adjust: handleCalibrationChange } =
    useCalibration();
  const meter = useCameraMeter(calibrationOffset);
  const { access, meterAtPoint, unlock } = meter;
  // Still-photo output for the shutter; kept in a ref so the capture hook reads
  // the latest instance without re-subscribing each render. Force JPEG (the iOS
  // default is HEIC, which Skia's grayscale pass can't decode). Refreshed in an
  // effect rather than during render, since render must stay pure — the ref is
  // only read later, from the capture hook's own handler.
  const photoOutput = usePhotoOutput({ containerFormat: 'jpeg' });
  const photoOutputRef = useRef<CameraPhotoOutput | null>(photoOutput);
  useEffect(() => {
    photoOutputRef.current = photoOutput;
  });
  const capture = useMeterCapture(photoOutputRef);
  const { flashStyle, triggerFlash } = useShutterFlash();
  // Seed the solver from the last persisted locked setting + ISO (read once).
  const initialSettings = useMemo(() => getMeterSettings(), []);
  // When off, all film-log integration is hidden (clean standalone meter).
  const [linkFilmLog] = useLinkFilmLog();
  // Lock the meter ISO to the active roll's rated EI (default on, tap to unlock);
  // skipped entirely while the film-log link is off. Resolved before the solver so
  // the locked EI can be derived into it rather than written back from an effect.
  const { rollIso, isoLocked, lockedIso, setLocked } =
    useMeterIsoLock(linkFilmLog);
  const solver = useLightMeterSolver(meter.ev, initialSettings, lockedIso);
  const { setIso } = solver;
  const toggleLock = useCallback(() => {
    // Commit the pinned EI as we unlock, so the meter stays on the EI the user has
    // been metering at instead of snapping back to the ISO from before the lock.
    if (isoLocked && rollIso != null) {
      setIso(rollIso);
    }
    setLocked(!isoLocked);
  }, [isoLocked, rollIso, setIso, setLocked]);
  // The roll the meter logs to supplies the film for the reciprocity link, only
  // while the film-log link is on and only when its film stock name matches a
  // reciprocity film unambiguously (`reciprocityFilmFor`).
  const { roll: meterRoll } = useMeterRoll();
  const filmStockName = linkFilmLog ? meterRoll?.filmStockName : undefined;
  const { message: toastMessage, show: showToast } = useToast();
  const onIsoBlocked = useCallback(
    () => showToast(`Tap EI ${rollIso} at the top right to unlock ISO`),
    [showToast, rollIso]
  );
  const onScrubTapHint = useCallback(
    () => showToast('Hold and drag to select a value'),
    [showToast]
  );
  // Only one overlay (custom-ISO sheet or settings sheet) can be open at a time.
  const [overlay, setOverlay] = useState<'customIso' | 'settings' | null>(null);
  const onCustomIso = useCallback(() => setOverlay('customIso'), []);
  const [meteringMode, setMeteringMode] = useState<MeteringMode>('matrix');
  const [meterPoint, setMeterPoint] = useState<{ x: number; y: number } | null>(
    null
  );
  // The active scrub: which setting and the option index the drag started from.
  // Set on grab, cleared on release — drives the floating wheel.
  const [scrub, setScrub] = useState<{
    target: SelectorTarget;
    baseIndex: number;
  } | null>(null);
  // Live drag offset (px) the active scrubber writes and the wheel reads, so it
  // glides on the native side without re-rendering this screen each frame.
  const dragY = useDragOffset();
  // Frame size is only read inside handlers (to spot-meter center), so a ref
  // keeps layout updates from triggering re-renders.
  const sizeRef = useRef<{ width: number; height: number } | null>(null);

  // Persist the locked setting (priority + both values) and ISO so they survive
  // tab changes and app restarts.
  useEffect(() => {
    setMeterSettings({
      priority: solver.priority,
      aperture: solver.aperture,
      shutterSpeed: solver.shutterSpeed,
      iso: solver.iso,
    });
  }, [solver.priority, solver.aperture, solver.shutterSpeed, solver.iso]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    sizeRef.current = {
      width: e.nativeEvent.layout.width,
      height: e.nativeEvent.layout.height,
    };
  }, []);

  const enterMatrix = useCallback(() => {
    setMeteringMode('matrix');
    setMeterPoint(null);
    unlock();
  }, [unlock]);

  const enterSpot = useCallback(
    (point: { x: number; y: number }) => {
      setMeteringMode('spot');
      setMeterPoint(point);
      void meterAtPoint(point).then((metered) => {
        if (metered) return;
        // Never show a reticle on a point the reading does not come from.
        enterMatrix();
        showToast('This camera cannot meter one spot');
      });
    },
    [enterMatrix, meterAtPoint, showToast]
  );

  const handleModeChange = useCallback(
    (mode: MeteringMode) => {
      if (mode === 'matrix') {
        enterMatrix();
      } else {
        const frame = sizeRef.current;
        // Wait until we know the frame size; otherwise spot-metering would
        // target the top-left corner (0,0) instead of the center.
        if (!frame) return;
        enterSpot({ x: frame.width / 2, y: frame.height / 2 });
      }
    },
    [enterMatrix, enterSpot]
  );

  // Each setting (aperture / shutter / ISO) as a drag-scrubbable field. The
  // roll's rated EI is injected into the ISO options and accented.
  const fields = useMeterScrubFields(
    solver,
    rollIso,
    isoLocked,
    onIsoBlocked,
    onCustomIso
  );

  if (!access.device || !access.hasPermission) {
    return <MeterUnavailable access={access} />;
  }

  const isSpot = meteringMode === 'spot';

  // The shutter for the link: the dial's value, or the unsnapped solved time
  // when the dial clamped a long one to 30". The pill sits in the top-left
  // stack under the gear, clear of the shutter button; it is not rendered
  // while a scrub is active, nor while a solved shutter has no light reading
  // behind it.
  const solution = solver.solution;
  const shutterSeconds = meterShutterForLink({
    displayed: fields.shutter.value,
    solved: solution.shutterSpeed,
    locked: fields.shutter.locked === true,
    outOfRange: solution.outOfRange,
    max: METER_MAX_SHUTTER_SPEED,
  });
  const reciprocity = reciprocityStep({
    shutterSeconds,
    filmStockName,
    opened: 0,
  });
  const nextStep =
    reciprocity === null ||
    scrub ||
    (fields.shutter.calculated && meter.ev === null)
      ? null
      : {
          label: reciprocity.label,
          accessibilityLabel:
            reciprocity.accessibilityLabel ?? reciprocity.label,
          onPress: () => {
            const step = reciprocityStep({
              shutterSeconds,
              filmStockName,
              opened: Date.now(),
            });
            if (step) openToolPath(step.path);
          },
        };

  return (
    <View style={styles.container} onLayout={onLayout}>
      <MeterPreview
        meter={meter}
        device={access.device}
        photoOutput={photoOutput}
        onSpot={enterSpot}
        onCentre={() => handleModeChange('spot')}
      />

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.52)', 'rgba(0,0,0,0.18)', 'transparent']}
        locations={[0, 0.58, 1]}
        style={styles.topShade}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['transparent', 'rgba(0,0,0,0.24)', 'rgba(0,0,0,0.68)']}
        locations={[0, 0.42, 1]}
        style={styles.bottomShade}
      />

      {/* Spot reticle: only shown in spot mode, on the metered point. */}
      {isSpot && meterPoint ? (
        <View
          pointerEvents="none"
          style={[
            styles.reticle,
            {
              left: meterPoint.x - RETICLE_SIZE / 2,
              top: meterPoint.y - RETICLE_SIZE / 2,
            },
          ]}
        >
          <Reticle />
        </View>
      ) : null}

      <MeterTopControls
        top={topControlsTop}
        rollIso={rollIso}
        isoLocked={isoLocked}
        toggleLock={toggleLock}
        linkFilmLog={linkFilmLog}
        onOpenSettings={() => setOverlay('settings')}
        nextStep={nextStep}
      />

      <MeterBottomControls
        bottom={insets.bottom + TAB_BAR_CLEARANCE}
        scrub={scrub}
        fields={fields}
        meteringMode={meteringMode}
        onModeChange={handleModeChange}
        dragY={dragY}
        ev={meter.ev}
        evNote={meterStatusText(meter.status)}
        outOfRange={solver.solution.outOfRange}
        onScrubStart={(target, baseIndex) => setScrub({ target, baseIndex })}
        onScrubEnd={() => setScrub(null)}
        onScrubTapHint={onScrubTapHint}
      />

      {/* Bottom-center shutter + log-frame sheet (extracted to keep the screen
          lean; capture state lives in useMeterCapture). */}
      <MeterCaptureControls
        capture={capture}
        aperture={measuredValue(fields.aperture, meter.ev)}
        shutterSpeed={measuredValue(fields.shutter, meter.ev)}
        iso={solver.iso}
        bottom={insets.bottom + TAB_BAR_CLEARANCE + shutterClearance(fontScale)}
        showShutter={!scrub && linkFilmLog}
        onShutter={triggerFlash}
      />

      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.flash, flashStyle]}
      />

      {toastMessage ? <MeterToast message={toastMessage} /> : null}

      {overlay === 'customIso' ? (
        <CustomIsoSheet
          visible
          onClose={() => setOverlay(null)}
          onSubmit={solver.setIso}
        />
      ) : null}

      <MeterSettingsSheet
        visible={overlay === 'settings'}
        onClose={() => setOverlay(null)}
        calibrationOffset={calibrationOffset}
        onCalibrationChange={handleCalibrationChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b0b0c' },
  topShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 190,
  },
  bottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 340,
  },
  flash: { backgroundColor: '#ffffff' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0b0b0c',
  },
  text: { color: '#f5f5f4' },
  reticle: { position: 'absolute' },
  topControlStack: {
    position: 'absolute',
    right: TOP_STACK_MARGIN,
    alignItems: 'flex-end',
    gap: 8,
  },
  topLeftStack: {
    position: 'absolute',
    left: TOP_STACK_MARGIN,
    alignItems: 'flex-start',
    gap: 8,
  },
  settingsButton: {
    width: TOUCH_TARGET,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  isoPill: {
    gap: 6,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  logButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  logButtonTextLocked: { color: '#facc15' },
  bottomStack: {
    position: 'absolute',
    left: 12,
    right: 12,
    // Both children stretch full-width; the control slot below aligns the
    // toggle/ruler within it, and the readout panel is full-width.
    alignItems: 'flex-start',
    gap: 8,
  },
  // Holds the matrix/spot toggle or the scrub ruler, above the readout.
  bottomControlSlot: { alignSelf: 'stretch' },
  // Idle: pin the matrix/spot toggle bottom-right (clear of the centered
  // shutter). While scrubbing: keep the ruler left, as before.
  bottomControlToggle: { alignItems: 'flex-end' },
  bottomControlScrub: { alignItems: 'flex-start' },
  resultsPanel: {
    alignSelf: 'stretch',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
});
