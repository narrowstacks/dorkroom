import type { Film } from '@dorkroom/api';
import {
  type CalculationSource,
  type DevelopmentCombinationView,
  getKnownCombinationDilution,
  getNamedDilution,
  getRecipeAgitation,
  isFilmDevOrgUrl,
  isHigherTemperature,
  isNonStandardTemperature,
  recipeIdOf,
  type RecipeSpeedChoice,
  type RecipeTemperatureChoice,
} from '@dorkroom/logic';
import { ExternalLink, Link2, Pencil, Star, Trash2 } from 'lucide-react';
import { type FC, type Ref, useId } from 'react';
import { useTemperature } from '../../contexts/temperature-context';
import { cn } from '../../lib/cn';
import { Tag } from '../ui/tag';
import { CalculatedTime, type CalculatedTimeEntry } from './calculated-time';
import { RecipeAboutSections } from './recipe-about-sections';
import {
  RecipeChoiceChips,
  type RecipeChoiceOption,
} from './recipe-choice-chips';
import {
  describeSpeed,
  recipeTitle,
  shortTime,
  spokenTime,
  temperatureText,
  timeWithUnit,
} from './recipe-detail-shared';
import { RecipeReadout } from './recipe-readout';
import { TemperatureUnitToggle } from './temperature-unit-toggle';
import { VolumeMixer } from './volume-mixer';

/** Round numbers in each unit, not one unit's numbers converted. */
const MIX_PRESETS = { ml: [300, 500, 1000], floz: [8, 16, 32] } as const;

const ACTION_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-1 border-primary px-4 text-sm font-medium text-primary transition-colors hoverable-action-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

export interface RecipePanelActionsProps {
  isSaved: boolean;
  onToggleSaved: () => void;
  onCopyLink: () => void;
  className?: string;
}

/** Save and Copy link: under the title on the wide layout, under the mixer on the phone. */
export const RecipePanelActions: FC<RecipePanelActionsProps> = ({
  isSaved,
  onToggleSaved,
  onCopyLink,
  className,
}) => (
  <div className={cn('flex flex-wrap gap-2', className)}>
    <button type="button" onClick={onToggleSaved} className={ACTION_BUTTON}>
      <Star
        aria-hidden="true"
        className="size-4"
        style={{ fill: isSaved ? 'currentColor' : 'transparent' }}
      />
      {isSaved ? 'Saved' : 'Save'}
    </button>
    <button type="button" onClick={onCopyLink} className={ACTION_BUTTON}>
      <Link2 aria-hidden="true" className="size-4" />
      Copy link
    </button>
  </div>
);

/**
 * The big time with its unit on its baseline beside it, so it reads as a
 * duration and not a time of day. The temperature is in the readout beside it,
 * but a screen reader hears it here, in the one sentence with the time. The
 * phone's sizes fit time and unit together at 320px up to 99:59; only a
 * three-digit time wraps "minutes" under itself there.
 */
const TimeReadout: FC<{
  timeMinutes: number;
  temperatureF: number;
  spokenTemperature: string;
  isPhone: boolean;
}> = ({ timeMinutes, temperatureF, spokenTemperature, isPhone }) => {
  const isOffRoomTemperature = isNonStandardTemperature(temperatureF);
  const { value, unit } = timeWithUnit(timeMinutes);
  const spokenFlag = isHigherTemperature(temperatureF) ? 'high' : 'low';
  return (
    <p className="m-0">
      <span
        aria-hidden="true"
        className={cn(
          'flex flex-wrap items-baseline',
          isPhone ? 'gap-x-2' : 'gap-x-3'
        )}
      >
        <span
          className={cn(
            'block font-bold leading-none tracking-tight text-primary',
            isPhone ? 'text-6xl min-[375px]:text-7xl' : 'text-7xl lg:text-8xl'
          )}
        >
          {value}
        </span>
        <span
          className={cn(
            'font-semibold text-secondary',
            isPhone ? 'text-base min-[375px]:text-xl' : 'text-2xl lg:text-3xl'
          )}
        >
          {unit}
        </span>
      </span>
      <span className="sr-only">
        Development time {spokenTime(timeMinutes)} at {spokenTemperature}
        {isOffRoomTemperature && `, ${spokenFlag} temperature`}
      </span>
    </p>
  );
};

const RecipeNotes: FC<{ notes: string | null }> = ({ notes }) =>
  notes && (
    <div className="rounded-xl border border-secondary bg-border-muted p-4 text-sm">
      <div className="text-xs uppercase tracking-wide text-muted">Notes</div>
      <p className="mt-1 leading-relaxed text-secondary [overflow-wrap:anywhere]">
        {notes}
      </p>
    </div>
  );

export interface RecipePanelProps {
  view: DevelopmentCombinationView;
  /**
   * The film the picker has open. Wins over `view.film`, which can name a
   * rebrand sibling of the film being looked at.
   */
  film?: Film | null;
  /** Called with the recipe behind a chip. */
  onSelectRecipe: (view: DevelopmentCombinationView) => void;
  /** From `getTemperatureChoices`. Chips show only with two or more. */
  temperatureChoices: readonly RecipeTemperatureChoice[];
  /** From `getSpeedChoices`. Chips show only with two or more. */
  speedChoices: readonly RecipeSpeedChoice[];
  /** From `getCalculationSource`. Leave out to offer no calculated times. */
  calculationSource?: CalculationSource | null;
  /** The typed temperature, kept by the page like `mixVolumeMl`. */
  calculatedTimeEntry?: CalculatedTimeEntry;
  onCalculatedTimeEntryChange?: (entry: CalculatedTimeEntry) => void;
  isSaved: boolean;
  onToggleSaved: () => void;
  onCopyLink: () => void;
  /** Custom recipes only: the buttons are not drawn for an official one. */
  onEdit: () => void;
  onDelete: () => void;
  /**
   * `phone` leaves out the C/F toggle for the page to place, hides the title,
   * which the page's header buttons already say, and moves the source, Save and
   * Copy link below the mixer.
   */
  layout?: 'wide' | 'phone';
  /** For moving focus to the heading after a search pick. */
  headingRef?: Ref<HTMLHeadingElement>;
  /** The mixer's total, kept by the page so a layout change does not reset it. */
  mixVolumeMl?: number;
  onMixVolumeMlChange?: (ml: number) => void;
  className?: string;
}

/**
 * The recipe workbench's right-hand side: the time first and largest, then
 * agitation and source, the alternatives the source publishes, and a mixer.
 * Every time shown is a published value from the views passed in, except the one
 * `CalculatedTime` works out, which says so and stays inside that component.
 */
export const RecipePanel: FC<RecipePanelProps> = ({
  view,
  film: filmProp,
  onSelectRecipe,
  temperatureChoices,
  speedChoices,
  calculationSource,
  calculatedTimeEntry,
  onCalculatedTimeEntryChange,
  isSaved,
  onToggleSaved,
  onCopyLink,
  onEdit,
  onDelete,
  layout = 'wide',
  headingRef,
  mixVolumeMl,
  onMixVolumeMlChange,
  className,
}) => {
  const { unit } = useTemperature();
  const mixHeadingId = useId();
  const { combination, developer } = view;
  const film = filmProp === undefined ? view.film : filmProp;
  const isPhone = layout === 'phone';
  const isCustom = view.source === 'custom';

  const dilution = getKnownCombinationDilution(combination, developer);
  const agitation = getRecipeAgitation(view);

  const celsius = temperatureText(combination, 'celsius');
  const fahrenheit = temperatureText(combination, 'fahrenheit');

  const temperatureOptions: RecipeChoiceOption[] = temperatureChoices.map(
    ({ view: choice }) => {
      const label = temperatureText(choice.combination, unit);
      const time = choice.combination.timeMinutes;
      return {
        id: recipeIdOf(choice),
        label,
        detail: shortTime(time),
        accessibleName: `${label}, ${spokenTime(time)}`,
      };
    }
  );

  const speedOptions: RecipeChoiceOption[] = speedChoices.map((choice) => {
    const { view: option } = choice;
    const label = `EI ${option.combination.shootingIso}`;
    const time = option.combination.timeMinutes;
    const notes = [
      ...(choice.isBoxSpeed ? ['box speed'] : []),
      ...(choice.temperatureDiffers
        ? [`at ${temperatureText(option.combination, unit)}`]
        : []),
    ];
    return {
      id: recipeIdOf(option),
      label,
      detail: shortTime(time),
      notes,
      accessibleName: [label, spokenTime(time), ...notes].join(', '),
    };
  });

  const pick =
    (choices: readonly { view: DevelopmentCombinationView }[]) =>
    (id: string) => {
      const chosen = choices.find((choice) => recipeIdOf(choice.view) === id);
      if (chosen) onSelectRecipe(chosen.view);
    };

  const currentId = recipeIdOf(view);
  const idIfListed = (options: readonly RecipeChoiceOption[]) =>
    options.some((option) => option.id === currentId) ? currentId : null;

  const source = combination.infoSource;
  const speed = describeSpeed(combination.shootingIso, film?.isoSpeed);
  const sourceLabel = isFilmDevOrgUrl(source) ? 'FilmDev.org' : 'View source';
  const headingId = useId();
  // flex-1 with a basis sizes a column's height, leaving blank gaps on the phone.
  const chipGroupClass = isPhone ? 'min-w-0' : 'min-w-0 flex-1 basis-64';

  // Reference, not setup, so it is one quiet line: under the readout where there
  // is room, and on the phone below the mixer, which is needed first.
  const reference = (
    <dl className="m-0 flex flex-wrap items-center gap-x-6 text-sm">
      {agitation && (
        <div className="flex min-w-0 items-center gap-2">
          <dt className="text-tertiary">Agitation</dt>
          <dd className="m-0 min-w-0 text-primary">{agitation}</dd>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <dt className="text-tertiary">Source</dt>
        <dd className="m-0 flex flex-wrap items-center gap-x-2 text-primary">
          {combination.tags?.map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
          {isCustom && (
            <span className="min-w-0 [overflow-wrap:anywhere]">
              Your recipe{combination.name && `, “${combination.name}”`}
            </span>
          )}
          {source ? (
            <a
              href={source}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
            >
              {sourceLabel}
              <ExternalLink aria-hidden="true" className="size-3" />
            </a>
          ) : (
            !isCustom && <span className="text-tertiary">Not in source</span>
          )}
        </dd>
      </div>
    </dl>
  );

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'flex min-w-0 flex-col',
        isPhone ? 'gap-5' : 'gap-6',
        className
      )}
    >
      {isPhone ? (
        // The header's buttons already name all of this on screen. Out of flow, so
        // it takes no gap; still the target for focus after a pick.
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className="sr-only focus-visible:outline-none"
        >
          {recipeTitle(film, developer)}
        </h2>
      ) : (
        <header className="flex flex-col gap-3">
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="min-w-0 rounded-lg text-2xl font-semibold tracking-tight text-primary [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)] md:text-3xl"
          >
            {recipeTitle(film, developer)}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <TemperatureUnitToggle className="min-h-11 shrink-0 whitespace-nowrap" />
            <RecipePanelActions
              isSaved={isSaved}
              onToggleSaved={onToggleSaved}
              onCopyLink={onCopyLink}
            />
          </div>
        </header>
      )}

      {/* Side by side only when the panel has room for the time and three
          readable tiles; otherwise the tiles take a full-width row below. */}
      <div className="@container flex flex-col gap-3">
        <div className="grid grid-cols-1 items-end gap-4 @min-[40rem]:grid-cols-[auto_minmax(min-content,1fr)] @min-[40rem]:gap-x-8">
          <TimeReadout
            timeMinutes={combination.timeMinutes}
            temperatureF={combination.temperatureF}
            spokenTemperature={`${celsius} and ${fahrenheit}`}
            isPhone={isPhone}
          />
          <RecipeReadout
            dilution={dilution}
            dilutionName={getNamedDilution(combination, developer)}
            shootingIso={combination.shootingIso}
            boxIso={film?.isoSpeed}
            speed={speed}
            temperature={combination}
            unit={unit}
          />
        </div>
        {!isPhone && reference}
      </div>

      {(temperatureOptions.length > 1 || speedOptions.length > 1) && (
        <div
          className={cn(
            'flex',
            isPhone ? 'min-w-0 flex-col gap-5' : 'flex-wrap gap-6'
          )}
        >
          {temperatureOptions.length > 1 && (
            <RecipeChoiceChips
              className={chipGroupClass}
              label="Temperature"
              options={temperatureOptions}
              value={idIfListed(temperatureOptions)}
              onChange={pick(temperatureChoices)}
              scroll={isPhone}
            />
          )}
          {speedOptions.length > 1 && (
            <RecipeChoiceChips
              className={chipGroupClass}
              label="Speed"
              options={speedOptions}
              value={idIfListed(speedOptions)}
              onChange={pick(speedChoices)}
              scroll={isPhone}
            />
          )}
        </div>
      )}

      {calculationSource && (
        <CalculatedTime
          source={calculationSource}
          onSelectRecipe={onSelectRecipe}
          initialEntry={calculatedTimeEntry}
          onEntryChange={onCalculatedTimeEntryChange}
        />
      )}

      <section
        aria-labelledby={mixHeadingId}
        className={
          isPhone
            ? 'rounded-2xl border-1 border-secondary bg-[color:var(--color-surface)] p-4'
            : 'border-t border-secondary pt-5'
        }
      >
        <h3
          id={mixHeadingId}
          className="mb-3 text-sm font-semibold text-primary"
        >
          Mix it
        </h3>
        {dilution === null ? (
          <p className="text-sm text-primary">
            Dilution not known: the one this recipe was saved with is no longer
            listed, so there is nothing to mix from.{' '}
            {isCustom
              ? 'Edit the recipe to choose another.'
              : 'Check where the recipe came from.'}
          </p>
        ) : (
          <VolumeMixer
            dilutionString={dilution}
            presets={MIX_PRESETS}
            developerPart={
              /powder/i.test(developer?.type ?? '') ? 'stock' : 'concentrate'
            }
            volumeMl={mixVolumeMl}
            onVolumeMlChange={onMixVolumeMlChange}
          />
        )}
      </section>

      {isPhone && (
        <div className="flex flex-col gap-3">
          {reference}
          <RecipePanelActions
            isSaved={isSaved}
            onToggleSaved={onToggleSaved}
            onCopyLink={onCopyLink}
            className="[&>button]:flex-1"
          />
        </div>
      )}

      <RecipeNotes notes={combination.notes} />

      <RecipeAboutSections view={view} film={film} />

      {isCustom && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onEdit}
            className={cn(ACTION_BUTTON, 'flex-1')}
          >
            <Pencil aria-hidden="true" className="size-4" />
            Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-1 border-secondary bg-delete px-4 text-sm font-medium text-delete transition-colors hover:bg-delete-hover hover:text-delete-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
          >
            <Trash2 aria-hidden="true" className="size-4" />
            Delete
          </button>
        </div>
      )}
    </section>
  );
};
