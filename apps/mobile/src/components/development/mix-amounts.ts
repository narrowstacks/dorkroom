import {
  calculateVolumes,
  type DilutionParsed,
  formatMixAmount,
  type MixAmountText,
  type VolumeUnit,
} from '@dorkroom/logic';

/** The two amounts to pour, as the Volume Mixer shows them. */
export interface MixAmounts {
  developer: MixAmountText;
  water: MixAmountText;
}

/**
 * The developer and water for a total, or null while the total is not a usable
 * amount (an emptied or zero field). `formatMixAmount` keeps the decimals a
 * small amount needs: rounded like a tank size, 1+300 reads 78% too much.
 */
export function mixAmounts(
  totalMl: number,
  dilution: DilutionParsed,
  unit: VolumeUnit
): MixAmounts | null {
  if (!Number.isFinite(totalMl) || totalMl <= 0) return null;
  const { concentrate, water } = calculateVolumes(totalMl, dilution);
  return {
    developer: formatMixAmount(concentrate, unit),
    water: formatMixAmount(water, unit),
  };
}
