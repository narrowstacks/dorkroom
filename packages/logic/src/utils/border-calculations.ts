/* ------------------------------------------------------------------ *
   border-calculations.ts
   -------------------------------------------------------------
   Geometry helpers adapted from the original border calculator
\* ------------------------------------------------------------------ */

import { BLADE_THICKNESS, EASEL_SIZES } from '../constants/border-calculator';
import {
  CALCULATION_CONSTANTS,
  DERIVED_CONSTANTS,
} from '../constants/calculations';
import { createMemoKey, roundToPrecision } from './precision';
import {
  formatDimensionPair,
  getDisplayUnitSymbol,
  type MeasurementUnit,
} from './unit-conversion';

const { BORDER_OPTIMIZATION, CACHE, PAPER } = CALCULATION_CONSTANTS;

/* ------------------------------------------------------------------ *
   Easel fitting helpers
 * ------------------------------------------------------------------ */

const SORTED_EASEL_SIZES = EASEL_SIZES.toSorted(
  (a, b) => a.width * a.height - b.width * b.height
);

/** The biggest easel by area, short side first ("20×24"); the custom-paper warning names it. */
const LARGEST_EASEL = (() => {
  const { width, height } = SORTED_EASEL_SIZES[SORTED_EASEL_SIZES.length - 1];
  return { width: Math.min(width, height), height: Math.max(width, height) };
})();

/** "21×25.5\"" or "60×80cm": a size in the user's unit, trailing zeros dropped. */
const formatSizeInUnit = (
  widthInches: number,
  heightInches: number,
  unit: MeasurementUnit
): string =>
  `${formatDimensionPair(widthInches, heightInches, unit, {
    includeUnit: false,
    // Label precision, not input precision: mm in metric (as the results show)
    maxPrecision: unit === 'imperial' ? 3 : 1,
  })}${getDisplayUnitSymbol(unit)}`;

/**
 * Warning shown when a custom paper is bigger than any standard easel, with
 * both sizes in the user's measurement unit.
 *
 * @example
 * ```typescript
 * formatPaperSizeWarning(23.622, 31.496, 'metric');
 * // 'Custom paper (60×80cm) exceeds largest standard easel (50.8×61cm).'
 * ```
 */
export const formatPaperSizeWarning = (
  widthInches: number,
  heightInches: number,
  unit: MeasurementUnit
): string =>
  `Custom paper (${formatSizeInUnit(widthInches, heightInches, unit)}) exceeds largest standard easel (${formatSizeInUnit(LARGEST_EASEL.width, LARGEST_EASEL.height, unit)}).`;

const exactMatchLookup = new Set(
  EASEL_SIZES.flatMap((e) => [
    `${e.width}x${e.height}`,
    `${e.height}x${e.width}`,
  ])
);

const fitMemo = new Map<string, ReturnType<typeof computeFit>>();

function computeFit(paperW: number, paperH: number, landscape: boolean) {
  const oriented = landscape
    ? { width: paperH, height: paperW }
    : { width: paperW, height: paperH };
  const isNonStandard = !exactMatchLookup.has(`${paperW}x${paperH}`);

  if (!isNonStandard) {
    const easel = EASEL_SIZES.find(
      (e) =>
        (e.width === oriented.width && e.height === oriented.height) ||
        (e.height === oriented.width && e.width === oriented.height)
    );

    if (easel) {
      const easelSize = { width: easel.width, height: easel.height };
      return {
        easelSize,
        effectiveSlot: easelSize,
        isNonStandardPaperSize: false,
      } as const;
    }
  }

  let bestFit: {
    easel: { width: number; height: number };
    slot: { width: number; height: number };
  } | null = null;
  let minWaste = Infinity;

  for (const easel of SORTED_EASEL_SIZES) {
    const fits =
      easel.width >= oriented.width && easel.height >= oriented.height;
    const fitsRotated =
      easel.height >= oriented.width && easel.width >= oriented.height;

    if (!fits && !fitsRotated) continue;

    const waste = easel.width * easel.height - oriented.width * oriented.height;
    if (waste < minWaste) {
      minWaste = waste;
      bestFit = {
        easel,
        slot: fits
          ? { width: easel.width, height: easel.height }
          : { width: easel.height, height: easel.width },
      };
      if (waste === 0) break;
    }
  }

  if (!bestFit) {
    return {
      easelSize: oriented,
      effectiveSlot: oriented,
      isNonStandardPaperSize: true,
    } as const;
  }

  return {
    easelSize: { width: bestFit.easel.width, height: bestFit.easel.height },
    effectiveSlot: bestFit.slot,
    isNonStandardPaperSize: true,
  } as const;
}

/**
 * Finds the optimal easel size and centering offsets for a given paper size.
 * Determines if the paper is a standard size or requires a custom easel.
 *
 * @param paperW - Paper width in inches
 * @param paperH - Paper height in inches
 * @param landscape - Whether the paper is oriented in landscape mode
 * @returns Object containing easel size, effective slot dimensions, and standard size flag
 * @example
 * ```typescript
 * const result = findCenteringOffsets(8, 10, false);
 * console.log(result.easelSize); // { width: 8, height: 10 }
 * console.log(result.isNonStandardPaperSize); // false
 * ```
 */
export const findCenteringOffsets = (
  paperW: number,
  paperH: number,
  landscape: boolean
) => {
  const key = createMemoKey(paperW, paperH, landscape);
  let cached = fitMemo.get(key);

  if (!cached) {
    cached = computeFit(paperW, paperH, landscape);
    if (fitMemo.size >= CACHE.MAX_MEMO_SIZE) {
      const firstKey = fitMemo.keys().next().value;
      if (firstKey) fitMemo.delete(firstKey);
    }
    fitMemo.set(key, cached);
  }

  return cached;
};

/* ------------------------------------------------------------------ *
   Blade thickness
 * ------------------------------------------------------------------ */

/**
 * Calculates the blade thickness based on paper dimensions.
 * Scales blade thickness relative to paper area to maintain proportional appearance.
 *
 * @param paperW - Paper width in inches
 * @param paperH - Paper height in inches
 * @returns Calculated blade thickness, defaults to standard thickness for invalid dimensions
 * @example
 * ```typescript
 * const thickness = calculateBladeThickness(8, 10);
 * console.log(thickness); // Returns scaled blade thickness
 * ```
 */
export const calculateBladeThickness = (paperW: number, paperH: number) => {
  if (paperW <= 0 || paperH <= 0) return BLADE_THICKNESS;

  const area = paperW * paperH;
  const scale = Math.min(
    DERIVED_CONSTANTS.BASE_PAPER_AREA /
      Math.max(area, BORDER_OPTIMIZATION.EPSILON),
    PAPER.MAX_SCALE_FACTOR
  );

  return Math.round(BLADE_THICKNESS * scale);
};

/**
 * Largest minimum border a sheet of paper allows: half of the smaller
 * dimension, minus 0.125" so at least a minimal print area remains.
 * The border sliders and the form schema both derive their upper
 * bound from this so a UI-reachable value always validates.
 */
export const computeMaxAllowedMinBorder = (
  paperW: number,
  paperH: number
): number => {
  const smallerDimension = Math.min(paperW, paperH);
  return Math.max(0, smallerDimension / 2 - 0.125);
};

/* ------------------------------------------------------------------ *
   Geometry helpers consumed by hooks
 * ------------------------------------------------------------------ */

/**
 * Computes the maximum print size that fits within the paper boundaries
 * while maintaining the specified aspect ratio and minimum border.
 *
 * @param paperW - Paper width in inches
 * @param paperH - Paper height in inches
 * @param ratioW - Desired aspect ratio width component
 * @param ratioH - Desired aspect ratio height component
 * @param minBorder - Minimum border width on all sides
 * @returns Object containing calculated print width and height
 * @example
 * ```typescript
 * const size = computePrintSize(8, 10, 2, 3, 0.5);
 * console.log(size); // { printW: 7.0, printH: 4.67 }
 * ```
 */
export const computePrintSize = (
  paperW: number,
  paperH: number,
  ratioW: number,
  ratioH: number,
  minBorder: number
) => {
  if (
    ratioW <= 0 ||
    ratioH <= 0 ||
    paperW <= 0 ||
    paperH <= 0 ||
    minBorder < 0
  ) {
    return { printW: 0, printH: 0 };
  }

  const availableW = paperW - 2 * minBorder;
  const availableH = paperH - 2 * minBorder;

  if (availableW <= 0 || availableH <= 0) {
    return { printW: 0, printH: 0 };
  }

  const targetRatio = ratioW / ratioH;
  const availableRatio = availableW / availableH;

  if (availableRatio > targetRatio) {
    const printH = availableH;
    return { printW: printH * targetRatio, printH };
  }

  const printW = availableW;
  return { printW, printH: printW / targetRatio };
};

/**
 * Clamps horizontal and vertical offsets to ensure the print stays within paper bounds.
 * Respects minimum border requirements unless explicitly ignored.
 *
 * @param paperW - Paper width in inches
 * @param paperH - Paper height in inches
 * @param printW - Print width in inches
 * @param printH - Print height in inches
 * @param minBorder - Minimum required border width
 * @param horizontalOffset - Desired horizontal offset from center
 * @param verticalOffset - Desired vertical offset from center
 * @param ignoreMinBorder - Whether to ignore minimum border constraints
 * @returns Object with clamped offsets, half dimensions, and warning messages
 * @example
 * ```typescript
 * const result = clampOffsets(8, 10, 6, 8, 0.5, 1, 0.5, false);
 * console.log(result.h, result.v); // Clamped horizontal and vertical offsets
 * console.log(result.warning); // Warning message if offsets were adjusted
 * ```
 */
export const clampOffsets = (
  paperW: number,
  paperH: number,
  printW: number,
  printH: number,
  minBorder: number,
  horizontalOffset: number,
  verticalOffset: number,
  ignoreMinBorder: boolean
) => {
  const halfW = (paperW - printW) / 2;
  const halfH = (paperH - printH) / 2;
  const maxH = Math.max(
    0,
    ignoreMinBorder ? halfW : Math.min(halfW - minBorder, halfW)
  );
  const maxV = Math.max(
    0,
    ignoreMinBorder ? halfH : Math.min(halfH - minBorder, halfH)
  );

  const clampedH = Math.max(-maxH, Math.min(maxH, horizontalOffset));
  const clampedV = Math.max(-maxV, Math.min(maxV, verticalOffset));

  const OFFSET_EPSILON = 1e-9;
  let warning: string | null = null;
  if (
    Math.abs(clampedH - horizontalOffset) > OFFSET_EPSILON ||
    Math.abs(clampedV - verticalOffset) > OFFSET_EPSILON
  ) {
    warning = ignoreMinBorder
      ? 'Offset adjusted to keep print on paper.'
      : 'Offset adjusted to honor min-border.';
  }

  return { halfW, halfH, h: clampedH, v: clampedV, warning };
};

/**
 * Calculates border widths from gap dimensions and offsets.
 * Converts centered positioning data into individual border measurements.
 *
 * @param halfW - Half of the horizontal gap between print and paper edges
 * @param halfH - Half of the vertical gap between print and paper edges
 * @param offsetH - Horizontal offset from center position; positive moves the print left
 * @param offsetV - Vertical offset from center position; positive moves the print down
 * @returns Object containing left, right, top, and bottom border widths
 * @example
 * ```typescript
 * const borders = bordersFromGaps(1.0, 1.5, 0.25, -0.1);
 * console.log(borders); // { left: 0.75, right: 1.25, top: 1.4, bottom: 1.6 }
 * ```
 */
export const bordersFromGaps = (
  halfW: number,
  halfH: number,
  offsetH: number,
  offsetV: number
) => ({
  left: halfW - offsetH,
  right: halfW + offsetH,
  bottom: halfH - offsetV,
  top: halfH + offsetV,
});

/**
 * Calculates blade position readings for trimming setup.
 * Converts print dimensions and shifts into blade positioning measurements.
 *
 * @param printW - Print width in inches
 * @param printH - Print height in inches
 * @param shiftX - Shift from center towards the right blade, in inches
 * @param shiftY - Shift from center towards the bottom blade, in inches
 * @returns Object containing blade readings for left, right, top, and bottom positions
 * @example
 * ```typescript
 * const readings = bladeReadings(6, 8, 0.1, -0.05);
 * console.log(readings); // { left: 5.8, right: 6.2, top: 8.1, bottom: 7.9 }
 * ```
 */
export const bladeReadings = (
  printW: number,
  printH: number,
  shiftX: number,
  shiftY: number
) => ({
  left: printW - 2 * shiftX,
  right: printW + 2 * shiftX,
  top: printH - 2 * shiftY,
  bottom: printH + 2 * shiftY,
});

/* ------------------------------------------------------------------ *
   Quarter-inch rounding helpers
 * ------------------------------------------------------------------ */

const QUARTER_INCH = 0.25;
const ROUNDING_EPSILON = 0.0001;

export interface QuarterInchRoundParams {
  paperWidth: number;
  paperHeight: number;
  ratioWidth: number;
  ratioHeight: number;
  currentMinBorder: number;
  printWidth: number;
  printHeight: number;
}

const isQuarterIncrement = (value: number) => {
  if (!Number.isFinite(value)) return false;
  const scaled = value / QUARTER_INCH;
  return Math.abs(scaled - Math.round(scaled)) < 0.001;
};

/**
 * Calculates a minimum border size that results in print dimensions being multiples of 0.25 inches.
 * Tries to find a border size close to the current one that satisfies this condition.
 *
 * @param params - Calculation parameters including paper, ratio, and current dimensions
 * @returns Optimized border size or null if no suitable solution found
 */
export const calculateQuarterInchMinBorder = ({
  paperWidth,
  paperHeight,
  ratioWidth,
  ratioHeight,
  currentMinBorder,
  printWidth,
  printHeight,
}: QuarterInchRoundParams): number | null => {
  if (
    paperWidth <= 0 ||
    paperHeight <= 0 ||
    ratioWidth <= 0 ||
    ratioHeight <= 0 ||
    printWidth <= 0 ||
    printHeight <= 0
  ) {
    return null;
  }

  const alreadyQuarterAligned =
    isQuarterIncrement(printWidth) && isQuarterIncrement(printHeight);
  if (alreadyQuarterAligned) {
    return null;
  }

  const unitWidth = ratioWidth * QUARTER_INCH;
  const unitHeight = ratioHeight * QUARTER_INCH;

  if (unitWidth <= 0 || unitHeight <= 0) {
    return null;
  }

  const widthMultiplier = Math.floor(
    (printWidth + ROUNDING_EPSILON) / unitWidth
  );
  const heightMultiplier = Math.floor(
    (printHeight + ROUNDING_EPSILON) / unitHeight
  );
  let multiplier = Math.min(widthMultiplier, heightMultiplier);

  if (multiplier <= 0) {
    return null;
  }

  const evaluateCandidate = (candidate: number) => {
    if (!Number.isFinite(candidate)) return null;
    if (candidate < currentMinBorder - ROUNDING_EPSILON) return null;

    const { printW, printH } = computePrintSize(
      paperWidth,
      paperHeight,
      ratioWidth,
      ratioHeight,
      candidate
    );

    if (
      printW <= 0 ||
      printH <= 0 ||
      printW > printWidth + QUARTER_INCH ||
      printH > printHeight + QUARTER_INCH
    ) {
      return null;
    }

    if (isQuarterIncrement(printW) && isQuarterIncrement(printH)) {
      // Candidates are of the form (paper - k * 0.25 * ratio) / 2, which can
      // require up to 3-4 decimal places (e.g. 0.875, steps of 1/16). The
      // app-wide 2-decimal rounding helper used elsewhere in this file would
      // destroy the quarter-inch alignment this function exists to produce,
      // so round to 4 decimals here instead — enough to clean float noise
      // while preserving every reachable candidate exactly.
      const roundedBorder = roundToPrecision(Math.max(candidate, 0), 4);
      if (Math.abs(roundedBorder - currentMinBorder) < ROUNDING_EPSILON) {
        return null;
      }
      return roundedBorder;
    }

    return null;
  };

  while (multiplier > 0) {
    const targetWidth = unitWidth * multiplier;
    const targetHeight = unitHeight * multiplier;

    if (targetWidth <= 0 || targetHeight <= 0) {
      break;
    }

    const widthCandidate = (paperWidth - targetWidth) / 2;
    const fromWidth = evaluateCandidate(widthCandidate);
    if (fromWidth !== null) {
      return fromWidth;
    }

    const heightCandidate = (paperHeight - targetHeight) / 2;
    if (Math.abs(heightCandidate - widthCandidate) > ROUNDING_EPSILON) {
      const fromHeight = evaluateCandidate(heightCandidate);
      if (fromHeight !== null) {
        return fromHeight;
      }
    }

    multiplier -= 1;
  }

  return null;
};
