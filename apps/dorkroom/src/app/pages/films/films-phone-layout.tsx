import { ResultsFrame } from '@dorkroom/ui';
import type { ReactNode } from 'react';
import {
  FilmsResultsPane,
  type FilmsResultsPaneProps,
} from './films-results-pane';

interface FilmsPhoneLayoutProps {
  results: FilmsResultsPaneProps;
  toolbar: ReactNode;
  /** Whether a film (or its skeleton) replaces the list. */
  filmOpen: boolean;
  /** Accessible name of the film page: "<brand> <name>". */
  pageLabel: string;
  /** The film page or its skeleton. */
  page: ReactNode;
}

/** Not `100dvh`, which Kindle ignores in an inline style (see base.css). */
export const PHONE_RESULTS_HEIGHT = 'calc(var(--viewport-height) - 120px)';

/**
 * Phone: the toolbar and rows, or the film page in their place. Opening a
 * film unmounts the rows, so their scroll position travels in
 * `results.scrollOffsetRef`.
 */
export function FilmsPhoneLayout({
  results,
  toolbar,
  filmOpen,
  pageLabel,
  page,
}: FilmsPhoneLayoutProps) {
  if (filmOpen) {
    return (
      <article
        aria-label={pageLabel}
        className="rounded-2xl border border-[color:var(--color-border-secondary)] bg-[color:var(--color-surface)] p-4"
      >
        {page}
      </article>
    );
  }
  return (
    <>
      {toolbar}
      <ResultsFrame id="film-results" tabIndex={-1}>
        <FilmsResultsPane {...results} />
      </ResultsFrame>
    </>
  );
}
