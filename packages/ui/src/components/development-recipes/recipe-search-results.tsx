import type {
  RecipeSearchHit,
  RecipeSearchResult,
  TemperatureUnit,
} from '@dorkroom/logic';
import { isNonStandardTemperature } from '@dorkroom/logic';
import { type FC, type ReactNode, type Ref, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useTemperature } from '../../contexts/temperature-context';
import { cn } from '../../lib/cn';
import { recipeTitle } from './recipe-detail-shared';
import { RecipeOptionList } from './recipe-option-list';
import { titledRecipeToOption } from './recipe-picker-option';

export interface RecipeSearchResultsProps {
  /** What was searched. Blank shows nothing. */
  query: string;
  /** From `searchRecipes`, on that query. */
  result: RecipeSearchResult;
  onSelectHit: (hit: RecipeSearchHit) => void;
  /** Raises the search's `limit`. Without it a capped list has no way past. */
  onShowMore?: () => void;
  /** Said when nothing matches, where "Try fewer words" would mislead. */
  emptyText?: string;
  /** The first result's button, for Enter in the search box to move to. */
  firstResultRef?: Ref<HTMLButtonElement>;
  /** The scrolling area, for a sheet that pins the search box above it. */
  className?: string;
  /** Drawn after the results, scrolling with them. */
  children?: ReactNode;
}

const statusText = (
  query: string,
  result: RecipeSearchResult,
  emptyText: string,
  unit: TemperatureUnit
) => {
  if (query.trim() === '') return '';
  if (result.total === 0) return emptyText;
  if (result.total === 1) return '1 recipe.';
  const count = result.truncated
    ? `Showing ${result.hits.length} of ${result.total}`
    : `${result.total} recipes`;
  // A search for a push or another speed has no box speed to lead with.
  // Nor has a typed 24°C, or a film published only away from 20°C, that to claim.
  const [first] = result.hits;
  const { shootingIso, temperatureF } = first.view.combination;
  return shootingIso === first.film.isoSpeed &&
    !isNonStandardTemperature(temperatureF)
    ? `${count}, box speed at ${unit === 'celsius' ? '20°C' : '68°F'} first.`
    : `${count}.`;
};

/** Search matches in the order `searchRecipes` gave, with a way past its cap. */
export const RecipeSearchResults: FC<RecipeSearchResultsProps> = ({
  query,
  result,
  onSelectHit,
  onShowMore,
  emptyText = 'No recipes match. Try fewer words.',
  firstResultRef,
  className,
  children,
}) => {
  const { unit } = useTemperature();
  const listRef = useRef<HTMLUListElement>(null);
  const hits = query.trim() === '' ? [] : result.hits;
  // The hit's own film and developer, never `view.film`: a rebrand-shared row
  // belongs to another film.
  const options = hits.map((hit) =>
    titledRecipeToOption({
      view: hit.view,
      title: recipeTitle(hit.film, hit.developer),
      dilution: hit.dilution,
      unit,
      showRoomTemperature: true,
    })
  );
  // Six rows of one film in one developer differ only in their second line, so the
  // pair is said once above them and that line leads.
  const pair = options[0]?.label;
  const isOnePair =
    options.length > 1 && options.every((option) => option.label === pair);
  const rows = isOnePair
    ? options.map((option) => ({
        ...option,
        label: option.detail ?? option.label,
        detail: undefined,
      }))
    : options;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {/* Always mounted: a live region inserted with its text is often skipped. */}
      <output className="block px-2 text-xs text-secondary">
        {statusText(query, result, emptyText, unit)}
      </output>
      {isOnePair && (
        <p className="px-3 pt-2 text-base font-semibold text-primary">{pair}</p>
      )}
      {hits.length > 0 && (
        <RecipeOptionList
          ref={listRef}
          label="Search results"
          options={rows}
          onSelect={(_value, index) => onSelectHit(hits[index])}
          rowRefValue={options[0]?.value}
          rowRef={firstResultRef}
        />
      )}
      {onShowMore && hits.length > 0 && result.truncated && (
        <button
          type="button"
          onClick={() => {
            // The last press removes this button, so focus moves on to the first
            // recipe it added, which has to be on the page by then.
            flushSync(onShowMore);
            listRef.current?.children[hits.length]
              ?.querySelector('button')
              ?.focus();
          }}
          className="min-h-11 self-start rounded-xl px-2 text-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
        >
          Show more
        </button>
      )}
      {children}
    </div>
  );
};
