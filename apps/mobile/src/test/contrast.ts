import { parseColor } from '@/theme/safelight';

// WCAG 2.x contrast over stacked translucent layers, for the theme's tests.

export type Rgb = readonly [number, number, number];

function parse(colour: string): readonly [number, number, number, number] {
  if (colour === 'transparent') return [0, 0, 0, 0];
  const parsed = parseColor(colour);
  if (parsed === null) throw new Error(`unparseable colour: ${colour}`);
  return parsed;
}

/** `layers` painted bottom to top; the first must be opaque. */
export function flatten(layers: readonly string[]): Rgb {
  return layers.reduce<Rgb>(
    (under, layer) => {
      const [r, g, b, a] = parse(layer);
      return [
        r * a + under[0] * (1 - a),
        g * a + under[1] * (1 - a),
        b * a + under[2] * (1 - a),
      ];
    },
    [0, 0, 0]
  );
}

function luminance(colour: Rgb): number {
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linear(colour[0]) +
    0.7152 * linear(colour[1]) +
    0.0722 * linear(colour[2])
  );
}

/** The ratio of `ink` (which may be translucent) drawn on `layers`. */
export function contrastOn(ink: string, layers: readonly string[]): number {
  const text = luminance(flatten([...layers, ink]));
  const ground = luminance(flatten(layers));
  return (Math.max(text, ground) + 0.05) / (Math.min(text, ground) + 0.05);
}
