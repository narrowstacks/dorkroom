import type { AppleMaps } from 'expo-maps';
import { useImperativeHandle, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { loadAppleMaps } from '@/lib/frame-map-native';
import { frameMapCamera } from '@/lib/frame-map-region';
import type { FrameMapProps } from './frame-map-props';

/**
 * The roll's frames on Apple Maps (Android draws them itself, see
 * `frame-map.android.tsx`). One marker per point: expo-maps resolves a tapped
 * marker by `MKMapItem` equality, so frames at one spot share a pin (see
 * `framePoints`).
 */
export function FrameMap({
  frames,
  points,
  height,
  tint,
  onSelect,
  ref,
}: FrameMapProps) {
  const mapRef = useRef<AppleMaps.MapView>(null);
  // The map keeps its own selection: cleared with the screen's, or tapping the
  // same pin again changes nothing natively and sends no event (seen on the
  // Simulator). The view method is an async native call; a rejection is
  // ignored rather than left unhandled.
  useImperativeHandle(
    ref,
    () => ({
      clearSelection: () => {
        Promise.resolve(mapRef.current?.selectMarker(undefined)).catch(
          () => {}
        );
      },
    }),
    []
  );
  const camera = useMemo(() => frameMapCamera(frames), [frames]);
  const markers = useMemo(
    () =>
      points.map((point) => ({
        id: point.id,
        coordinates: { latitude: point.latitude, longitude: point.longitude },
        monogram: point.monogram,
        title: point.title,
        tintColor: tint,
      })),
    [points, tint]
  );
  const maps = loadAppleMaps();
  if (maps === null || camera === null) return null;
  return (
    <View
      className="overflow-hidden rounded-2xl border-hw border-line"
      style={{ height }}
    >
      <maps.View
        ref={mapRef}
        style={{ flex: 1 }}
        cameraPosition={camera}
        markers={markers}
        colorScheme={maps.MapColorScheme.DARK}
        // Off on purpose: the location button and dot would ask for (or use)
        // the location permission, and POI selection is not what this is for.
        uiSettings={{ myLocationButtonEnabled: false }}
        properties={{ isMyLocationEnabled: false, selectionEnabled: false }}
        onMarkerClick={(marker) => {
          if (marker.id) onSelect(marker.id);
        }}
      />
    </View>
  );
}
