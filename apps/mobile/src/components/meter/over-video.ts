// What the Meter draws over the live camera, where the background can be
// anything. Each fill is dark enough that its text keeps 4.5:1 with a pure
// white scene behind it, counting neither the blur's own tint nor the screen's
// gradients, so both are extra margin. `over-video.test.ts` checks it.

/** Behind white or yellow text and icons: the round pills. */
export const PILL_FILL = 'rgba(18,18,18,0.72)';

/** Behind the readout and the scrub ruler, which also carry dimmer text. */
export const PANEL_FILL = 'rgba(18,18,18,0.8)';

/** One stat's cell, on top of the panel. */
export const CELL_FILL = 'rgba(255,255,255,0.055)';

/** The metering icon that is not selected, on a pill. */
export const INACTIVE_ON_PILL = 'rgba(255,255,255,0.8)';

/** "Under" in the readout: the shared direction blue is too dark over a bright
 * scene. The sign beside it carries the meaning. */
export const UNDER_ON_PANEL = '#93c5fd';

/** The Meter's text stops growing here, the same cap as the calculators'
 * results: it lies over the viewfinder, and past this it would hide the scene
 * being metered. The readout makes the room for it (`meter-layout.ts`). */
export const METER_MAX_FONT_SCALE = 1.6;

/** The scrub ruler's numbers stop sooner: each has one fixed-width column, which
 * is also the distance a finger drags per stop. The readout under it shows the
 * same value larger. */
export const RULER_MAX_FONT_SCALE = 1.2;
