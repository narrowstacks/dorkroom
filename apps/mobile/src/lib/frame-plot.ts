// A roll's located frames drawn to scale with no map under them: where each
// point sits in a box, and the scale bar that says how far apart they are.
// Android's roll map is this drawing (a Google map needs a key and would fetch
// tiles for the area). Pure, so it is tested in `frame-plot.test.ts`.
import { longitudeArc, type MapPoint } from '@/lib/frame-map-region';

/** Metres in one degree of latitude, on a sphere of the Earth's mean radius. */
const METRES_PER_DEGREE = (Math.PI / 180) * 6_371_009;
/** The drawing is never closer in than this across its shorter side, so the
 * few metres a phone's fixes wander do not look like a walk. */
export const MIN_SPAN_M = 100;
/** The scale bar is at most this share of the box's width. */
const BAR_MAX_SHARE = 0.35;
const METRES_PER_FOOT = 0.3048;
const FEET_PER_MILE = 5280;

export interface PlotSize {
  width: number;
  height: number;
}

export interface PlotPin {
  id: string;
  /** The pin's centre in the box, in points. */
  x: number;
  y: number;
}

export interface ScaleBar {
  /** In points. */
  length: number;
  /** "200 m", "5 km", "500 ft", "2 mi". */
  label: string;
}

export interface FramePlot {
  pins: PlotPin[];
  scaleBar: ScaleBar | null;
}

/** The largest 1, 2 or 5 times a power of ten that is not above `value`. */
export function roundDown(value: number): number {
  if (!(value > 0) || !Number.isFinite(value)) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  const leading = value / power;
  return (leading >= 5 ? 5 : leading >= 2 ? 2 : 1) * power;
}

function scaleBar(
  pointsPerMetre: number,
  maxLength: number,
  imperial: boolean
): ScaleBar | null {
  const metres = maxLength / pointsPerMetre;
  let length: number;
  let label: string;
  if (imperial) {
    const feet = metres / METRES_PER_FOOT;
    const inMiles = feet >= FEET_PER_MILE;
    const amount = roundDown(inMiles ? feet / FEET_PER_MILE : feet);
    length = amount * (inMiles ? FEET_PER_MILE : 1) * METRES_PER_FOOT;
    label = `${amount} ${inMiles ? 'mi' : 'ft'}`;
  } else {
    length = roundDown(metres);
    label = length >= 1000 ? `${length / 1000} km` : `${length} m`;
  }
  return length > 0 ? { length: length * pointsPerMetre, label } : null;
}

/**
 * Places the points in the box: north up, east right, one scale for both
 * axes, `inset` points kept clear at every edge. A degree of longitude is
 * shortened by the latitude, so distances are true across a roll's spread.
 * Points on both sides of the antimeridian stay together.
 */
export function plotFrames(
  points: readonly (MapPoint & { id: string })[],
  size: PlotSize,
  inset: number,
  imperial: boolean
): FramePlot {
  const width = size.width - 2 * inset;
  const height = size.height - 2 * inset;
  if (points.length === 0 || width <= 0 || height <= 0) {
    return { pins: [], scaleBar: null };
  }
  const latitudes = points.map((point) => point.latitude);
  const north = Math.max(...latitudes);
  const south = Math.min(...latitudes);
  const middle = (north + south) / 2;
  const arc = longitudeArc(points.map((point) => point.longitude));
  const metresPerLongitude =
    METRES_PER_DEGREE * Math.cos((middle * Math.PI) / 180);

  const pointsPerMetre = Math.min(
    width / Math.max(arc.span * metresPerLongitude, 1e-9),
    height / Math.max((north - south) * METRES_PER_DEGREE, 1e-9),
    Math.min(width, height) / MIN_SPAN_M
  );
  const pins = points.map((point) => {
    // Degrees from the middle, in [-180, 180).
    const east =
      ((((point.longitude - arc.center + 180) % 360) + 360) % 360) - 180;
    return {
      id: point.id,
      x: size.width / 2 + east * metresPerLongitude * pointsPerMetre,
      y:
        size.height / 2 +
        (middle - point.latitude) * METRES_PER_DEGREE * pointsPerMetre,
    };
  });
  return {
    pins,
    scaleBar: scaleBar(pointsPerMetre, width * BAR_MAX_SHARE, imperial),
  };
}

/**
 * A `geo:` link to one place, for the phone's own maps app. It is only ever
 * opened by a tap on "Open in Maps": that tap is what hands the coordinates
 * to another app.
 */
export function geoUri(point: MapPoint, label: string): string {
  const at = `${point.latitude.toFixed(6)},${point.longitude.toFixed(6)}`;
  return `geo:${at}?q=${at}(${encodeURIComponent(label)})`;
}
