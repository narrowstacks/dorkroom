import type { Film } from '@dorkroom/api';
import {
  type DevelopmentCombinationView,
  getKnownCombinationDilution,
} from '@dorkroom/logic';
import { type FC, useId } from 'react';
import { useTemperature } from '../../contexts/temperature-context';
import { recipeTitle } from './recipe-detail-shared';
import { RecipeOptionList } from './recipe-option-list';
import { titledRecipeToOption } from './recipe-picker-option';

export interface SavedRecipe {
  view: DevelopmentCombinationView;
  /**
   * The film the shortcut opens. Wins over `view.film`, which can name a
   * rebrand sibling.
   */
  film?: Film | null;
}

export interface SavedRecipesProps {
  recipes: readonly SavedRecipe[];
  onSelect: (recipe: SavedRecipe) => void;
  /** Id of the open recipe, from `recipeIdOf`. */
  currentId?: string | null;
  className?: string;
}

/** Saved recipes as one-tap shortcuts. Nothing at all when there are none. */
export const SavedRecipes: FC<SavedRecipesProps> = ({
  recipes,
  onSelect,
  currentId,
  className,
}) => {
  const { unit } = useTemperature();
  const headingId = useId();
  if (recipes.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className={className}>
      <h2 id={headingId} className="mb-2 text-sm font-semibold text-primary">
        Saved recipes
      </h2>
      <RecipeOptionList
        options={recipes.map(({ view, film }) =>
          titledRecipeToOption({
            view,
            title: recipeTitle(
              film === undefined ? view.film : film,
              view.developer
            ),
            dilution: getKnownCombinationDilution(
              view.combination,
              view.developer
            ),
            unit,
          })
        )}
        className="rounded-2xl border-1 border-secondary bg-[color:var(--color-surface)] p-1"
        currentValue={currentId}
        onSelect={(_value, index) => onSelect(recipes[index])}
      />
    </section>
  );
};
