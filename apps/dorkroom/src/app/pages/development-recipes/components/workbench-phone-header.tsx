import { recipeIdOf } from '@dorkroom/logic';
import { cn } from '@dorkroom/ui';
import {
  type RecipePickerOption,
  StepMark,
} from '@dorkroom/ui/development-recipes';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { Fragment, type ReactNode, type Ref } from 'react';
import type { RecipeWorkbench } from '../hooks/useRecipeWorkbench';

export type PhoneSheet = 'film' | 'developer' | 'recipe' | 'search' | 'menu';

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

export const ICON_BUTTON = `flex size-11 shrink-0 items-center justify-center rounded-xl border-1 border-primary transition-colors hoverable-action-btn ${FOCUS}`;

const FOCUS_INSET =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--color-focus-ring)]';

/** Inside the header's card, which draws the frame. */
const CARD_ICON_BUTTON = `recipe-focus-dash flex size-12 shrink-0 items-center justify-center transition-colors hoverable-icon-btn max-[359px]:w-11 ${FOCUS_INSET}`;

/**
 * The longest word kept whole: the longest in the catalogue ("Caffenol-C-M"). A
 * custom name can hold any word, and one too wide for the button has to break or
 * it is cut with no ellipsis.
 */
const MAX_UNBROKEN_LENGTH = 12;

/**
 * Where a film name may break: not at a hyphen, where "T-MAX" would read as "T-"
 * and "MAX", but after a slash, or "T-MAX/Ektapan P3200" needs three lines and
 * loses the part that tells it from the 400. The text stays exactly the name.
 */
const wordsOf = (text: string) => {
  const parts = text.split('/');
  return parts.map((part, partIndex) => {
    const isLast = partIndex === parts.length - 1;
    // Capturing, so the hyphenated words land at the odd indexes.
    const pieces = (isLast ? part : `${part}/`).split(/(\S*-\S*)/);
    return (
      // Names can repeat a part ("A/A"), and the order never changes.
      // oxlint-disable-next-line react/no-array-index-key
      <Fragment key={partIndex}>
        {pieces.map((piece, pieceIndex) =>
          pieceIndex % 2 === 1 && piece.length <= MAX_UNBROKEN_LENGTH ? (
            // oxlint-disable-next-line react/no-array-index-key
            <span key={pieceIndex} className="whitespace-nowrap">
              {piece}
            </span>
          ) : (
            piece
          )
        )}
        {!isLast && <wbr />}
      </Fragment>
    );
  });
};

interface FieldButtonProps {
  ref?: Ref<HTMLButtonElement>;
  caption: string;
  value: string;
  /**
   * `row` is the prompt's: tall, with its caption and step. `compact` is the open
   * recipe's, where the caption stays in the accessible name only.
   */
  size: 'row' | 'compact';
  mark?: ReactNode;
  /** Nothing chosen yet, so the value is only a hint. */
  isEmpty?: boolean;
  /** Up to two lines rather than one: a cut name can read as another film. */
  wrapValue?: boolean;
  /** Rounds the corners that meet the card's own. */
  className: string;
  onClick: () => void;
}

/**
 * A button in the header's card that opens a sheet. A long value ends in an
 * ellipsis here, and the screen reader and the sheet still get all of it.
 */
export function FieldButton({
  ref,
  caption,
  value,
  size,
  mark,
  isEmpty = false,
  wrapValue = false,
  className,
  onClick,
}: FieldButtonProps) {
  const isRow = size === 'row';
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      // Spelled out, because a <wbr> can read as a space in a computed name.
      aria-label={`${caption} ${value}`}
      className={cn(
        'recipe-focus-dash group flex w-full min-w-0 items-center justify-between text-left text-primary transition-colors hoverable-action-btn',
        FOCUS_INSET,
        isRow
          ? 'min-h-18 gap-3 px-4 py-2'
          : 'min-h-12 gap-1 py-1 pl-3 pr-2 max-[359px]:pl-2.5 max-[359px]:pr-1.5',
        className
      )}
    >
      {mark}
      <span className="min-w-0 flex-1">
        <span className={isRow ? 'block text-xs font-medium' : 'sr-only'}>
          {caption}
        </span>{' '}
        <span
          className={cn(
            'block tracking-tight',
            isRow
              ? 'text-lg leading-snug'
              : 'text-sm max-[359px]:text-[0.8125rem] max-[359px]:leading-tight',
            isEmpty
              ? 'font-medium text-tertiary group-hover:text-inherit'
              : 'font-semibold',
            wrapValue ? 'line-clamp-2 [overflow-wrap:break-word]' : 'truncate'
          )}
        >
          {wrapValue ? wordsOf(value) : value}
        </span>
      </span>
      <ChevronDown
        aria-hidden="true"
        className={cn('shrink-0', isRow ? 'size-5' : 'size-4')}
      />
    </button>
  );
}

/** The prompt's way into search: drawn as the search box that it opens. */
export function SearchButton({
  ref,
  query,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  query: string;
  onClick: () => void;
}) {
  const text = query || 'Film, developer or speed';
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={`Or search ${text}`}
      className={`group flex min-h-12 w-full min-w-0 items-center gap-3 rounded-2xl border-1 border-secondary bg-[color:var(--color-surface-muted)] px-4 text-left text-base text-primary transition-colors hoverable-action-btn ${FOCUS}`}
    >
      <Search aria-hidden="true" className="size-5 shrink-0" />
      <span
        className={cn(
          'min-w-0 flex-1 truncate',
          query ? 'font-medium' : 'text-tertiary group-hover:text-inherit'
        )}
      >
        {query || (
          <>
            Or search{' '}
            <span className="max-[374px]:hidden">film, developer or speed</span>
            <span className="min-[375px]:hidden">recipes</span>
          </>
        )}
      </span>
    </button>
  );
}

export interface PhoneRefs {
  film: Ref<HTMLButtonElement>;
  developer: Ref<HTMLButtonElement>;
  recipe: Ref<HTMLButtonElement>;
  search: Ref<HTMLButtonElement>;
  menu: Ref<HTMLButtonElement>;
}

interface HeaderProps {
  wb: RecipeWorkbench;
  refs: PhoneRefs;
  /** From `recipeRowsToPickerOptions`, so the recipe button and its sheet agree. */
  recipeOptions: readonly RecipePickerOption[];
  onOpen: (sheet: PhoneSheet) => void;
}

const labelOf = (
  options: readonly { value: string; label: string }[],
  key: string | undefined
) => options.find((option) => option.value === key)?.label;

/**
 * One card. On the prompt it holds Film and Developer as two tall numbered rows.
 * Once a recipe is open they sit side by side without captions, over a second row
 * with the recipe picker, search and menu. They are the same two buttons in both,
 * so focus survives the change. Side by side, each gets half or its whole name if
 * that is less, and the other takes the rest, so a short name beside a long one
 * stays on one line.
 */
export function WorkbenchPhoneHeader({
  wb,
  refs,
  recipeOptions,
  onOpen,
}: HeaderProps) {
  const { openView, film, developer } = wb;
  const isOpen = !!openView;
  const recipeId = openView ? recipeIdOf(openView) : null;
  const recipeLabel = labelOf(recipeOptions, recipeId ?? undefined);
  const size = isOpen ? 'compact' : 'row';
  const mark = (picker: 'film' | 'developer', step: number) =>
    isOpen ? undefined : (
      <StepMark
        step={step}
        state={wb[picker] ? 'done' : wb.needs === picker ? 'needed' : 'waiting'}
      />
    );

  return (
    <div className="rounded-2xl border-1 border-primary bg-[color:var(--color-surface)]">
      <div
        className={cn(
          'grid',
          isOpen ? 'grid-cols-[minmax(0,auto)_minmax(0,auto)]' : 'grid-cols-1'
        )}
      >
        <FieldButton
          ref={refs.film}
          caption="Film"
          value={labelOf(wb.filmOptions, film?.key) ?? 'Choose a film'}
          size={size}
          mark={mark('film', 1)}
          isEmpty={!film}
          wrapValue
          className={isOpen ? 'rounded-tl-[15px]' : 'rounded-t-[15px]'}
          onClick={() => onOpen('film')}
        />
        {/* A wrapper draws the line: on the button it would bend at the corners. */}
        <div
          className={cn(
            'flex min-w-0 border-secondary',
            isOpen ? 'border-l-1' : 'border-t-1'
          )}
        >
          <FieldButton
            ref={refs.developer}
            caption="Developer"
            value={
              labelOf(wb.developerOptions, developer?.key) ??
              'Choose a developer'
            }
            size={size}
            mark={mark('developer', 2)}
            isEmpty={!developer}
            wrapValue
            className={isOpen ? 'rounded-tr-[15px]' : 'rounded-b-[15px]'}
            onClick={() => onOpen('developer')}
          />
        </div>
      </div>
      {openView && (
        <div className="flex items-center border-t-1 border-secondary">
          <FieldButton
            ref={refs.recipe}
            caption="Recipe"
            value={recipeLabel ?? 'Choose a recipe'}
            size="compact"
            className="rounded-bl-[15px]"
            onClick={() => onOpen('recipe')}
          />
          <button
            ref={refs.search}
            type="button"
            aria-label="Search recipes"
            aria-haspopup="dialog"
            onClick={() => onOpen('search')}
            className={CARD_ICON_BUTTON}
          >
            <Search aria-hidden="true" className="size-5" />
          </button>
          <button
            ref={refs.menu}
            type="button"
            aria-label="Options"
            aria-haspopup="dialog"
            onClick={() => onOpen('menu')}
            className={`${CARD_ICON_BUTTON} rounded-br-[15px]`}
          >
            <SlidersHorizontal aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
