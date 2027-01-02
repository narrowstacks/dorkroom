import type { RecipeRow } from '@dorkroom/logic';
import type { FC } from 'react';
import { sharedRowTemperature } from './recipe-picker-option';
import { RecipeTemperatureChip } from './recipe-temperature-chip';

/**
 * One temperature chip for a whole list, in place of the same chip on every
 * row. Pairs with `recipeRowsToPickerOptions`, which leaves it off those rows.
 * Each row's spoken name still has its temperature, so this is not repeated.
 */
export const SharedTemperatureNote: FC<{ rows: readonly RecipeRow[] }> = ({
  rows,
}) => {
  const temperature = sharedRowTemperature(rows);
  if (!temperature) return null;
  const hasOthers = rows.some(({ temperatureDiffers }) => temperatureDiffers);
  return (
    <p
      aria-hidden="true"
      className="mb-2 mt-0 flex flex-wrap items-center gap-2 px-0.5 text-xs text-secondary"
    >
      <RecipeTemperatureChip
        temperatureC={temperature.temperatureC}
        temperatureF={temperature.temperatureF}
      />
      {hasOthers && 'unless a row says otherwise'}
    </p>
  );
};
