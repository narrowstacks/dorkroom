import { recipeIdOf } from '@dorkroom/logic';
import { useTemperature } from '@dorkroom/ui';
import {
  RecipePickerSheet,
  recipeRowsToPickerOptions,
  RecipeSearchSheet,
  SavedRecipes,
  SharedTemperatureNote,
} from '@dorkroom/ui/development-recipes';
import { SlidersHorizontal } from 'lucide-react';
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useOverlayStep } from '../hooks/useOverlayStep';
import type { RecipeWorkbench } from '../hooks/useRecipeWorkbench';
import type { WorkbenchUrlBinding } from '../workbench-url-binding';
import { UnresolvedCustomRecipes } from './unresolved-custom-recipes';
import {
  ICON_BUTTON,
  type PhoneSheet,
  SearchButton,
  WorkbenchPhoneHeader,
} from './workbench-phone-header';
import { WorkbenchPhoneMenu } from './workbench-phone-menu';
import { WorkbenchScopeNote } from './workbench-scope-note';
import {
  AddImportButtons,
  AddSearchedFilmButton,
  PromptHeading,
  PromptNote,
  RetryButton,
  WorkbenchBanners,
  WorkbenchPanel,
  WorkbenchSkeleton,
} from './workbench-shared';

/**
 * Why a sheet has nothing to show yet, with a Retry of its own, because the
 * page's is out of reach behind it.
 */
function SheetCatalogueStatus({
  wb,
  onRetryGone,
}: {
  wb: RecipeWorkbench;
  /** Moves focus on, after a Retry that worked removed itself. */
  onRetryGone: () => void;
}) {
  const hasFailed = wb.loadFailed && !wb.isLoaded;
  // A Retry that works removes itself, which would leave focus on nothing.
  const hadFailed = useRef(hasFailed);
  useEffect(() => {
    if (
      hadFailed.current &&
      !hasFailed &&
      document.activeElement === document.body
    ) {
      onRetryGone();
    }
    hadFailed.current = hasFailed;
    // Only the Retry going away should do this, not a new callback.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFailed]);
  return (
    <>
      {/* Mounted while empty: a live region added with its text can be skipped. */}
      <output className="block shrink-0 px-2 text-sm text-primary empty:hidden">
        {wb.isLoaded
          ? ''
          : hasFailed
            ? 'The recipe catalogue did not load.'
            : 'Loading recipes…'}
      </output>
      {hasFailed && (
        <div className="shrink-0 px-0.5">
          <RetryButton wb={wb} />
        </div>
      )}
    </>
  );
}

/**
 * The phone: pickers that open bottom sheets, and with a recipe open, the recipe
 * filling the screen under a compact header. It reads everything from the same
 * `useRecipeWorkbench` state as the wide layout, so a resize keeps the open
 * recipe, the search text and the mixer volume.
 */
export function WorkbenchPhoneLayout({
  wb,
  url,
}: {
  wb: RecipeWorkbench;
  url: WorkbenchUrlBinding;
}) {
  const { unit } = useTemperature();
  const { openView, film, developer } = wb;
  const isOpen = !!openView;

  // A search text already here, from `?q=` or the wide layout, opens the sheet,
  // unless this sheet was already closed on it.
  const [{ sheet, isFromUrl }, setOpenSheet] = useState<{
    sheet: PhoneSheet | null;
    isFromUrl?: boolean;
  }>(() =>
    wb.query.trim() === '' || wb.searchDismissed
      ? { sheet: null }
      : { sheet: 'search', isFromUrl: true }
  );
  const setSheet = (next: PhoneSheet | null) => setOpenSheet({ sheet: next });
  const close = () => setSheet(null);
  // One that came with the URL adds no step: it is how this entry looks, and a
  // new step after Back would drop the recipe that Forward leads to.
  const hasStep = (sheet !== null && !isFromUrl) || wb.modals.isAnyOpen;
  useOverlayStep(url.overlayStep, hasStep, () => {
    if (sheet === 'search') wb.dismissSearch();
    close();
    if (wb.modals.isSharedRecipeModalOpen) wb.declineSharedRecipe();
    wb.modals.closeAll();
  });
  const closeSearch = () => {
    wb.dismissSearch();
    close();
  };

  const filmRef = useRef<HTMLButtonElement>(null);
  const developerRef = useRef<HTMLButtonElement>(null);
  const recipeRef = useRef<HTMLButtonElement>(null);
  // The prompt's search button or the header's: only one is mounted.
  const searchRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [focusRowRequest, setFocusRowRequest] = useState(0);
  const focusPickerRow = () => setFocusRowRequest((count) => count + 1);
  const pickerProps = {
    focusRowRequest,
    // Blank until the catalogue is here: the status above the list says why.
    emptyText: !wb.isLoaded
      ? ''
      : wb.scope === 'all'
        ? 'No recipes to choose from.'
        : `No ${wb.scope} recipes to choose from.`,
    children: (
      <>
        <SheetCatalogueStatus wb={wb} onRetryGone={focusPickerRow} />
        <WorkbenchScopeNote wb={wb} onShowAll={focusPickerRow} />
      </>
    ),
  };
  // Start over lands on Film, which is a button here.
  useImperativeHandle(wb.pickersRef, () => ({
    focusFilm: () => filmRef.current?.focus(),
  }));

  // A pick that opens a recipe moves focus to its heading. Read after the commit,
  // because the heading may be mounted by that very pick.
  const [picks, setPicks] = useState(0);
  const pick = () => setPicks((count) => count + 1);
  useEffect(() => {
    if (picks > 0 && openView) wb.focusHeading();
    // Only a pick should do this, not every later change of recipe.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [picks]);

  const recipeOptions = useMemo(
    () => recipeRowsToPickerOptions(wb.rows, { unit, boxIso: wb.boxIso }),
    [wb.rows, unit, wb.boxIso]
  );
  const pickRecipe = (value: string) => {
    const row = wb.rows.find(({ view }) => recipeIdOf(view) === value);
    if (row) wb.pickRow(row.view);
  };

  const refs = {
    film: filmRef,
    developer: developerRef,
    recipe: recipeRef,
    search: searchRef,
    menu: menuRef,
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 pb-4 pt-4">
      <WorkbenchBanners wb={wb} />
      {wb.showSkeleton ? (
        <WorkbenchSkeleton />
      ) : (
        <>
          <section
            aria-labelledby="workbench-title"
            className="flex min-w-0 flex-col gap-3"
          >
            {isOpen ? (
              <h1 id="workbench-title" className="sr-only">
                What are you developing?
              </h1>
            ) : (
              // Sets Film and Developer across the middle of the screen, in reach
              // of a thumb: half the height, less their own half, the gap and the
              // page padding. `svh`, so they stay put as the browser's bar hides.
              <div className="mb-2 flex min-h-[calc(50svh-7rem)] flex-col justify-end">
                <PromptHeading
                  action={
                    <button
                      ref={menuRef}
                      type="button"
                      aria-label="Options"
                      aria-haspopup="dialog"
                      onClick={() => setSheet('menu')}
                      className={ICON_BUTTON}
                    >
                      <SlidersHorizontal
                        aria-hidden="true"
                        className="size-5"
                      />
                    </button>
                  }
                />
              </div>
            )}
            <WorkbenchPhoneHeader
              wb={wb}
              refs={refs}
              recipeOptions={recipeOptions}
              onOpen={setSheet}
            />
            <WorkbenchScopeNote
              wb={wb}
              onShowAll={() => filmRef.current?.focus()}
            />
            <PromptNote wb={wb} />
            {!isOpen && (
              <>
                <SearchButton
                  ref={searchRef}
                  query={wb.query.trim()}
                  onClick={() => setSheet('search')}
                />
                <SavedRecipes
                  className="mt-3"
                  recipes={wb.savedRecipes}
                  onSelect={(recipe) => {
                    pick();
                    wb.pickSaved(recipe);
                  }}
                />
                <UnresolvedCustomRecipes
                  recipes={wb.unresolvedCustom}
                  onEdit={wb.editRecipe}
                  onDelete={wb.deleteRecipe}
                />
                <div className="-mt-1 flex flex-wrap gap-x-1">
                  <AddImportButtons wb={wb} isQuiet />
                </div>
              </>
            )}
          </section>

          {openView && <WorkbenchPanel wb={wb} layout="phone" />}
        </>
      )}

      <RecipePickerSheet
        isOpen={sheet === 'film'}
        onClose={close}
        title="Film"
        filterLabel="Filter films"
        options={wb.filmOptions}
        selectedValue={film?.key}
        onSelect={(value) => {
          pick();
          wb.selectFilm(value);
        }}
        returnFocus={filmRef}
        {...pickerProps}
      />
      <RecipePickerSheet
        isOpen={sheet === 'developer'}
        onClose={close}
        title="Developer"
        filterLabel="Filter developers"
        options={wb.developerOptions}
        selectedValue={developer?.key}
        onSelect={(value) => {
          pick();
          wb.selectDeveloper(value);
        }}
        returnFocus={developerRef}
        {...pickerProps}
      />
      <RecipePickerSheet
        isOpen={sheet === 'recipe'}
        onClose={close}
        title="Recipe"
        filterLabel="Filter recipes"
        options={recipeOptions}
        selectedValue={openView ? recipeIdOf(openView) : null}
        onSelect={(value) => {
          pick();
          pickRecipe(value);
        }}
        returnFocus={recipeRef}
        {...pickerProps}
      >
        {pickerProps.children}
        <SharedTemperatureNote rows={wb.rows} />
      </RecipePickerSheet>
      <RecipeSearchSheet
        isOpen={sheet === 'search'}
        onClose={closeSearch}
        query={wb.query}
        onQueryChange={wb.setQuery}
        resultsQuery={wb.resultsQuery}
        result={wb.searchResult}
        onSelectHit={wb.pickSearchHit}
        returnFocus={searchRef}
        inputRef={searchInputRef}
        onShowMore={wb.showMoreResults}
        afterResults={
          <>
            <AddSearchedFilmButton wb={wb} onAction={closeSearch} />
            <WorkbenchScopeNote
              wb={wb}
              onShowAll={() => searchInputRef.current?.focus()}
            />
          </>
        }
        emptyText={wb.searchEmptyText}
      >
        <SheetCatalogueStatus
          wb={wb}
          onRetryGone={() => searchInputRef.current?.focus()}
        />
      </RecipeSearchSheet>
      <WorkbenchPhoneMenu
        wb={wb}
        isOpen={sheet === 'menu'}
        onClose={close}
        returnFocus={menuRef}
        onPicked={pick}
      />
    </div>
  );
}
