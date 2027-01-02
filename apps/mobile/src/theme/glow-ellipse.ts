/** The backdrop glow's ellipse, in percent of the view it fills. */
export interface GlowEllipse {
  radiusX: number;
  radiusY: number;
  /** From the top edge; negative is above it. */
  centerY: number;
  /** At the centre. */
  opacity: number;
}

/** Where the glow has faded out, in percent of its radii. */
export const GLOW_END = 55;

/** Centred above the screen, so only the glow's lower part shows. */
export const GLOW_ELLIPSE: GlowEllipse = {
  radiusX: 75,
  radiusY: 75,
  centerY: -10,
  opacity: 0.12,
};
