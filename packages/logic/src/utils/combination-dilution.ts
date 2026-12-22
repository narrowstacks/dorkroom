import type { Combination, Developer } from '@dorkroom/api';

/**
 * A recipe's dilution as people read it: its custom dilution, else the
 * developer's dilution it points at, else "Stock" (a recipe whose dilution is
 * missing or blank was developed in stock solution).
 *
 * @example
 * ```typescript
 * getCombinationDilution({ customDilution: null, dilutionId: '2' }, ddx); // '1+4'
 * ```
 */
export function getCombinationDilution(
  combination: Pick<Combination, 'customDilution' | 'dilutionId'>,
  developer: Pick<Developer, 'dilutions'> | null | undefined
): string {
  const custom = combination.customDilution?.trim();
  if (custom) return custom;
  const { dilutionId } = combination;
  const match =
    developer && dilutionId
      ? developer.dilutions.find((d) => String(d.id) === String(dilutionId))
      : undefined;
  return match?.dilution?.trim() || 'Stock';
}

/**
 * `getCombinationDilution`, or null when the recipe points at a developer's
 * dilution and the developer is gone or no longer lists it. Reading that as
 * "Stock" would tell someone to pour neat developer, so say it is unknown
 * instead. A recipe with no dilution at all still reads as Stock.
 */
export function getKnownCombinationDilution(
  combination: Pick<Combination, 'customDilution' | 'dilutionId'>,
  developer: Pick<Developer, 'dilutions'> | null | undefined
): string | null {
  const { customDilution, dilutionId } = combination;
  const isUnknown =
    !customDilution?.trim() &&
    !!dilutionId &&
    !developer?.dilutions.some((d) => String(d.id) === String(dilutionId));
  return isUnknown ? null : getCombinationDilution(combination, developer);
}

/**
 * The maker's name for a recipe's dilution, "Dilution B" for HC-110 1:31, or
 * null. Most dilutions are named by their ratio, which would say it twice.
 */
export function getNamedDilution(
  {
    customDilution,
    dilutionId,
  }: Pick<Combination, 'customDilution' | 'dilutionId'>,
  developer: Pick<Developer, 'dilutions'> | null | undefined
): string | null {
  if (customDilution?.trim() || !dilutionId) return null;
  const name = developer?.dilutions
    .find((d) => String(d.id) === String(dilutionId))
    ?.name?.trim();
  return name && /^dilution\s+[a-z]$/i.test(name) ? name : null;
}
