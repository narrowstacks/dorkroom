import type { Combination, Developer, Dilution } from '@dorkroom/api';

type DilutionFields = Pick<Combination, 'customDilution' | 'dilutionId'>;
type DilutionLists = Pick<Developer, 'dilutions'> | null | undefined;

const findListedDilution = (
  dilutionId: string | null,
  developer: DilutionLists
): Dilution | undefined =>
  dilutionId
    ? developer?.dilutions.find((d) => String(d.id) === String(dilutionId))
    : undefined;

/**
 * A recipe's dilution as people read it: its custom dilution, else the
 * developer's dilution it points at, by its ratio or, without one, its name. A
 * name such as "Dilution B" says no amounts: `parseDilution` returns null for it.
 *
 * Null when the recipe points at a dilution that is not listed, or is listed
 * with neither. Reading that as "Stock" would tell someone to pour neat
 * developer, so say it is unknown instead. Only a recipe with no dilution at all
 * reads as Stock without the data saying so.
 *
 * @example
 * ```typescript
 * getKnownCombinationDilution({ customDilution: null, dilutionId: '2' }, ddx); // '1+4'
 * ```
 */
export function getKnownCombinationDilution(
  { customDilution, dilutionId }: DilutionFields,
  developer: DilutionLists
): string | null {
  const custom = customDilution?.trim();
  if (custom) return custom;
  if (!dilutionId) return 'Stock';
  const listed = findListedDilution(dilutionId, developer);
  return listed?.dilution?.trim() || listed?.name?.trim() || null;
}

/**
 * `getKnownCombinationDilution`, with "Stock" where the dilution is not known.
 * That can be wrong, so new code should use `getKnownCombinationDilution` and
 * say so instead.
 */
export function getCombinationDilution(
  combination: DilutionFields,
  developer: DilutionLists
): string {
  return getKnownCombinationDilution(combination, developer) ?? 'Stock';
}

/**
 * The maker's name for a recipe's dilution, "Dilution B" for HC-110 1:31, or
 * null. Most dilutions are named by their ratio, and one with no ratio already
 * reads as its name: either would say it twice.
 */
export function getNamedDilution(
  { customDilution, dilutionId }: DilutionFields,
  developer: DilutionLists
): string | null {
  if (customDilution?.trim()) return null;
  const listed = findListedDilution(dilutionId, developer);
  if (!listed?.dilution?.trim()) return null;
  const name = listed.name?.trim();
  return name && /^dilution\s+[a-z]$/i.test(name) ? name : null;
}
