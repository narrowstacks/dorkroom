import { useSafelight } from '@/components/safelight/safelight-provider';
import { INK } from '@/theme/ink';
import { parseColor, SAFELIGHT } from '@/theme/safelight';

export interface ChartLineProps {
  stroke: string;
  strokeOpacity: number;
}

export interface ChartTickProps {
  fill: string;
  opacity: number;
}

export interface ChartInk {
  /** A white line at `alpha`; under safelight a red line stepped by weight. */
  line: (alpha: number) => ChartLineProps;
  /** Axis tick text: the level of `text-ink-40`, tertiary red under safelight. */
  tick: () => ChartTickProps;
}

/** SVG takes a colour and an opacity apart, so the alpha is read off the ink. */
const TICK_ALPHA = parseColor(INK.hint)?.[3] ?? 1;

const NORMAL: ChartInk = {
  line: (alpha) => ({ stroke: '#ffffff', strokeOpacity: alpha }),
  tick: () => ({ fill: '#ffffff', opacity: TICK_ALPHA }),
};

const SAFELIGHT_INK: ChartInk = {
  // The faint grid stays a dim hairline; axes and markers step up.
  line: (alpha) =>
    alpha <= 0.15
      ? { stroke: SAFELIGHT.outline, strokeOpacity: 0.5 }
      : alpha <= 0.25
        ? { stroke: SAFELIGHT.outline, strokeOpacity: 1 }
        : { stroke: SAFELIGHT.outlineSelected, strokeOpacity: 1 },
  tick: () => ({ fill: SAFELIGHT.textTertiary, opacity: 1 }),
};

/** Chart line and tick colours for the current mode, from the theme levels. */
export function useChartInk(): ChartInk {
  const { on } = useSafelight();
  return on ? SAFELIGHT_INK : NORMAL;
}
