import type { SelectItem } from '@dorkroom/logic';
import { type Ref, useImperativeHandle, useRef } from 'react';
import { cn } from '../../lib/cn';
import {
  SearchableSelect,
  type SearchableSelectHandle,
} from '../searchable-select';
import { StepMark } from './step-mark';

export interface FilmDeveloperSelectionHandle {
  /**
   * Focuses the Film input without opening its list, for after Start over. On a
   * touch screen the browser may still raise the keyboard.
   */
  focusFilm: () => void;
}

interface FilmDeveloperSelectionProps {
  ref?: Ref<FilmDeveloperSelectionHandle>;
  selectedFilm: string;
  onFilmChange: (value: string) => void;
  filmOptions: SelectItem[];
  selectedDeveloper: string;
  onDeveloperChange: (value: string) => void;
  developerOptions: SelectItem[];
  /** The picker still needed, which `columns` marks with a filled number. */
  needs?: 'film' | 'developer';
  /**
   * `columns` puts the two side by side from `md` up, `stacked` always one
   * above the other. Both give the inputs 44px targets or more and no frame, for a
   * page that lays out its own surfaces. The page has its own Start over, so
   * the inputs carry no clear control.
   */
  layout?: 'columns' | 'stacked';
  className?: string;
}

export function FilmDeveloperSelection({
  ref,
  selectedFilm,
  onFilmChange,
  filmOptions,
  selectedDeveloper,
  onDeveloperChange,
  developerOptions,
  needs,
  layout = 'columns',
  className,
}: FilmDeveloperSelectionProps) {
  const filmSelectRef = useRef<SearchableSelectHandle>(null);
  useImperativeHandle(ref, () => ({
    focusFilm: () => filmSelectRef.current?.focusWithoutOpening(),
  }));

  const isStacked = layout === 'stacked';
  const triggerClass = isStacked
    ? 'min-h-11 pr-8'
    : 'min-h-13 rounded-xl text-base';
  const mark = (picker: 'film' | 'developer', step: number, value: string) =>
    isStacked ? undefined : (
      <StepMark
        step={step}
        state={value ? 'done' : needs === picker ? 'needed' : 'waiting'}
      />
    );

  return (
    <div className={cn('relative z-10', className)}>
      <div
        className={cn('grid grid-cols-1 gap-4', !isStacked && 'md:grid-cols-2')}
      >
        <SearchableSelect
          ref={filmSelectRef}
          label="Film"
          placeholder="Search films..."
          selectedValue={selectedFilm}
          onValueChange={onFilmChange}
          items={filmOptions}
          labelMark={mark('film', 1, selectedFilm)}
          triggerClassName={triggerClass}
          allowClear={false}
        />
        <SearchableSelect
          label="Developer"
          placeholder="Search developers..."
          selectedValue={selectedDeveloper}
          onValueChange={onDeveloperChange}
          items={developerOptions}
          labelMark={mark('developer', 2, selectedDeveloper)}
          triggerClassName={triggerClass}
          allowClear={false}
        />
      </div>
      {/* The mark alone says nothing to a screen reader. */}
      <p aria-live="polite" className="sr-only">
        {needs ? `Choose a ${needs} next.` : ''}
      </p>
    </div>
  );
}
