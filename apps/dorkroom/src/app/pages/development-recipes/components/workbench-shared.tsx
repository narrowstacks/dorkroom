import { LiveStatusAlert, Skeleton } from '@dorkroom/ui';
import { RecipePanel } from '@dorkroom/ui/development-recipes';
import { FlaskConical, Plus, RotateCcw, Upload } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import type { RecipeWorkbench } from '../hooks/useRecipeWorkbench';
import { OpenRecipeAnnouncement } from './open-recipe-announcement';
import { SharedRecipeNotice } from './shared-recipe-notice';

export const SIDE_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-1 border-secondary px-4 text-sm font-medium text-primary transition-colors hoverable-action-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

/** For actions that must not compete with the pickers: no frame, same target. */
export const QUIET_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-secondary transition-colors hoverable-action-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

/** The page's question, under the same tile that the home page gives this tool. */
export function PromptHeading({ action }: { action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-xl border-1 border-[color:var(--accent-rose-border)] text-[color:var(--color-on-accent)] [background:var(--accent-rose-gradient)]"
        >
          <FlaskConical className="size-5" />
        </span>
        {action}
      </div>
      <h1
        id="workbench-title"
        className="text-balance text-[2.5rem] font-semibold leading-[1.1] tracking-tight text-primary max-[374px]:text-4xl md:text-5xl"
        style={{ fontFamily: 'var(--font-family-display)' }}
      >
        What are you developing?
      </h1>
    </div>
  );
}

export function WorkbenchSkeleton() {
  return (
    <div
      data-testid="workbench-skeleton"
      aria-hidden="true"
      className="flex flex-col gap-6 md:flex-row md:items-start"
    >
      <div className="flex shrink-0 flex-col gap-4 md:w-72 lg:w-80">
        <Skeleton className="border-1 border-secondary h-11 w-full rounded-xl" />
        <Skeleton className="border-1 border-secondary h-11 w-full rounded-xl" />
        <Skeleton className="border-1 border-secondary h-11 w-full rounded-xl" />
        <Skeleton className="border-1 border-secondary h-40 w-full rounded-xl" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <Skeleton className="border-1 border-secondary h-8 w-2/3 rounded-lg" />
        <Skeleton className="border-1 border-secondary h-24 w-1/2 rounded-lg" />
        <Skeleton className="border-1 border-secondary h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}

/** A sheet's Retry too: the page's own is out of reach behind an open sheet. */
export function RetryButton({ wb }: { wb: RecipeWorkbench }) {
  return (
    <button
      type="button"
      // Not `disabled`, which would drop focus from the button just pressed.
      aria-disabled={wb.isRefreshing}
      onClick={() => {
        if (!wb.isRefreshing) void wb.retry();
      }}
      className={SIDE_BUTTON}
    >
      <RotateCcw aria-hidden="true" className="size-4" />
      {wb.isRefreshing ? 'Retrying…' : 'Retry'}
    </button>
  );
}

/** Quiet, because everything on the page still works. */
function RefreshFailedNotice({ wb }: { wb: RecipeWorkbench }) {
  const { refreshFailed, focusHeading } = wb;
  // A Retry that works removes itself, which would leave focus on nothing. Only
  // then: a refresh that recovers by itself must not move the reader.
  const retryHasFocus = useRef(false);
  useEffect(() => {
    if (refreshFailed || !retryHasFocus.current) return;
    retryHasFocus.current = false;
    focusHeading();
  }, [refreshFailed, focusHeading]);
  return (
    <div
      className={
        refreshFailed
          ? 'flex flex-wrap items-center gap-x-3 gap-y-2'
          : // Out of the flow, so that the page's gap ignores it.
            'absolute'
      }
      onFocus={() => {
        retryHasFocus.current = true;
      }}
      onBlur={() => {
        retryHasFocus.current = false;
      }}
    >
      {/* Mounted while empty: a live region added with its text can be skipped. */}
      <output className="text-sm text-secondary">
        {refreshFailed &&
          'The recipes could not be updated. The ones already here still work.'}
      </output>
      {refreshFailed && <RetryButton wb={wb} />}
    </div>
  );
}

/**
 * The shared-link notice, load failure with Retry and the screen reader line.
 * The notice leads, so that Retry sits below both when the load failed them.
 */
export function WorkbenchBanners({ wb }: { wb: RecipeWorkbench }) {
  return (
    <>
      <SharedRecipeNotice
        isLoading={wb.isLoadingSharedRecipe}
        message={wb.sharedRecipeError ?? null}
        onDismiss={wb.dismissSharedRecipeError}
      />
      <LiveStatusAlert
        action="error"
        message={
          wb.loadFailed
            ? 'The recipe catalogue did not load. Your custom recipes are still here.'
            : null
        }
      />
      {wb.loadFailed && (
        <div>
          <RetryButton wb={wb} />
        </div>
      )}
      <RefreshFailedNotice wb={wb} />
      <OpenRecipeAnnouncement wb={wb} />
    </>
  );
}

/** Mounted while empty: a live region added with its text can be skipped. */
export function PromptNote({ wb }: { wb: RecipeWorkbench }) {
  return (
    <output className="block text-sm text-secondary empty:hidden">
      {wb.promptNote ?? (wb.isLoading ? 'Loading recipes…' : '')}
    </output>
  );
}

/** Two children, for the caller's own list: it may lead with Start over. */
export function AddImportButtons({
  wb,
  onAction,
  isQuiet = false,
}: {
  wb: RecipeWorkbench;
  /** Runs before either action, for a sheet that has to close first. */
  onAction?: () => void;
  /** Without frames, for the prompt, where the pickers come first. */
  isQuiet?: boolean;
}) {
  const buttonClass = isQuiet ? QUIET_BUTTON : SIDE_BUTTON;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          onAction?.();
          wb.openCustomForm();
        }}
        className={buttonClass}
      >
        <Plus aria-hidden="true" className="size-4" />
        Add custom recipe
      </button>
      {wb.isLoaded && (
        <button
          type="button"
          onClick={() => {
            onAction?.();
            wb.openImport();
          }}
          className={buttonClass}
        >
          <Upload aria-hidden="true" className="size-4" />
          Import recipe
        </button>
      )}
    </>
  );
}

/**
 * Starts the form from a searched film that has no recipes. For the phone's
 * sheet, which covers the page's own "Add custom recipe".
 */
export function AddSearchedFilmButton({
  wb,
  onAction,
}: {
  wb: RecipeWorkbench;
  /** Runs first, for a sheet that has to close. */
  onAction: () => void;
}) {
  if (!wb.searchFoundFilmOnly) return null;
  return (
    <button
      type="button"
      onClick={() => {
        onAction();
        wb.openCustomForm({ fromSearch: true });
      }}
      className={`${SIDE_BUTTON} self-start`}
    >
      <Plus aria-hidden="true" className="size-4" />
      Add your own
    </button>
  );
}

/** The open recipe, under the note on any part of the link it could not honour. */
export function WorkbenchPanel({
  wb,
  layout,
  className,
}: {
  wb: RecipeWorkbench;
  layout?: 'phone';
  className?: string;
}) {
  const { openView, film } = wb;
  if (!openView) return null;
  return (
    <>
      {wb.hintNote && (
        <p className="rounded-xl border-1 border-secondary p-3 text-sm text-primary">
          {wb.hintNote}
        </p>
      )}
      <RecipePanel
        layout={layout}
        className={className}
        view={openView}
        film={film?.film}
        onSelectRecipe={wb.pickChoice}
        temperatureChoices={wb.temperatureChoices}
        speedChoices={wb.speedChoices}
        calculationSource={wb.calculationSource}
        calculatedTimeEntry={wb.calculatedTimeEntry}
        onCalculatedTimeEntryChange={wb.setCalculatedTimeEntry}
        isSaved={wb.isSaved}
        onToggleSaved={() => wb.toggleSaved(openView)}
        onCopyLink={wb.copyLink}
        onEdit={() => wb.editRecipe(openView)}
        onDelete={() => wb.deleteRecipe(openView)}
        headingRef={wb.headingRef}
        mixVolumeMl={wb.mixVolumeMl}
        onMixVolumeMlChange={wb.setMixVolumeMl}
      />
    </>
  );
}
