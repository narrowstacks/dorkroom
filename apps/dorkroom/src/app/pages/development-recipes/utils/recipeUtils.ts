import type { Developer, Film } from '@dorkroom/api';
import type { CustomRecipe, CustomRecipeFormData } from '@dorkroom/logic';
import type { DevelopmentCombinationView } from '@dorkroom/ui';

/**
 * Default values for custom recipe form. No time or agitation: a made-up value
 * would save as if the user had entered it.
 */
export const CUSTOM_RECIPE_FORM_DEFAULT: CustomRecipeFormData = {
  name: '',
  useExistingFilm: true,
  selectedFilmId: '',
  customFilm: undefined,
  useExistingDeveloper: true,
  selectedDeveloperId: '',
  customDeveloper: undefined,
  temperatureF: 68,
  timeMinutes: 0,
  shootingIso: 400,
  pushPull: 0,
  agitationSchedule: '',
  notes: '',
  selectedDilutionId: '',
  customDilution: '',
  isPublic: false,
  isFavorite: false,
};

/**
 * Converts a DevelopmentCombinationView to CustomRecipeFormData
 * Used when editing an existing recipe. Pass the stored record when there is
 * one so its custom flags decide custom-ness.
 */
export const convertRecipeToFormData = (
  view: DevelopmentCombinationView,
  stored?: CustomRecipe
): CustomRecipeFormData => {
  const combination = view.combination;
  // The stored flags decide, never the id: recipes saved before #510 can hold
  // a catalogue uuid with `isCustomFilm: true`. The id prefix is only the
  // fallback when there is no stored record to ask.
  const isCustomFilm = stored
    ? stored.isCustomFilm
    : combination.filmStockId.startsWith('custom_film_');
  const isCustomDeveloper = stored
    ? stored.isCustomDeveloper
    : combination.developerId.startsWith('custom_dev_');
  // The view only carries what a catalogue Developer has, so saving from it
  // alone would wipe the rest of a stored custom developer.
  const storedDeveloper = stored?.isCustomDeveloper
    ? stored.customDeveloper
    : undefined;

  return {
    name: combination.name || '',
    useExistingFilm: !isCustomFilm,
    selectedFilmId: isCustomFilm ? '' : combination.filmStockId,
    customFilm: isCustomFilm
      ? {
          brand: view.film?.brand || '',
          name: view.film?.name || '',
          isoSpeed: view.film?.isoSpeed || 400,
          colorType:
            view.film?.colorType === 'color' || view.film?.colorType === 'slide'
              ? view.film.colorType
              : 'bw',
          grainStructure: view.film?.grainStructure || '',
          description: view.film?.description || '',
        }
      : undefined,
    useExistingDeveloper: !isCustomDeveloper,
    selectedDeveloperId: isCustomDeveloper ? '' : combination.developerId,
    customDeveloper: isCustomDeveloper
      ? {
          manufacturer: view.developer?.manufacturer || '',
          name: view.developer?.name || '',
          type: view.developer?.type || 'powder',
          filmOrPaper: 'film', // Default to film since API only provides boolean
          notes: view.developer?.notes || '',
          mixingInstructions: '', // Developer type doesn't have this field
          safetyNotes: '', // Developer type doesn't have this field
          ...storedDeveloper,
          // Stored records can hold null here: NaN was once saved, and JSON
          // turns it to null. The form and schema take a number or nothing.
          workingLifeHours: storedDeveloper?.workingLifeHours ?? undefined,
          stockLifeMonths: storedDeveloper?.stockLifeMonths ?? undefined,
          dilutions: storedDeveloper?.dilutions?.length
            ? storedDeveloper.dilutions
            : view.developer?.dilutions?.length
              ? view.developer.dilutions
              : [{ name: 'Stock', dilution: 'Stock' }],
        }
      : undefined,
    temperatureF: combination.temperatureF,
    timeMinutes: combination.timeMinutes,
    shootingIso: combination.shootingIso,
    pushPull: combination.pushPull || 0,
    agitationSchedule: combination.agitationSchedule || '',
    notes: combination.notes || '',
    selectedDilutionId: combination.dilutionId
      ? String(combination.dilutionId)
      : combination.customDilution
        ? 'custom'
        : '',
    customDilution: combination.customDilution || '',
    isPublic: false, // Default to false for editing
    isFavorite: false,
  };
};

/** The recipe catalogue, its pickers and the form's own list leave these out. */
export const isColorFilm = ({ colorType }: Pick<Film, 'colorType'>) =>
  colorType === 'color' || colorType === 'slide';

/** What is on screen when "Add custom recipe" is pressed. */
export interface CustomRecipeStart {
  view: DevelopmentCombinationView | null;
  /**
   * The pickers' film and developer, when they are the catalogue's own, or a film
   * that was searched for and has no recipes.
   */
  film?: Film;
  developer?: Developer;
}

/**
 * A new recipe that starts from what is open: its film, developer, dilution, EI
 * and temperature. The time, name, agitation and notes are the user's to give.
 */
export const startCustomRecipeFormData = (
  { view, film, developer }: CustomRecipeStart,
  stored?: CustomRecipe
): CustomRecipeFormData => {
  const base = view
    ? {
        ...convertRecipeToFormData(view, stored),
        name: '',
        timeMinutes: 0,
        agitationSchedule: '',
        notes: '',
      }
    : {
        ...CUSTOM_RECIPE_FORM_DEFAULT,
        shootingIso: film?.isoSpeed ?? CUSTOM_RECIPE_FORM_DEFAULT.shootingIso,
      };
  if (film && isColorFilm(film)) {
    // The form lists black and white film only, so this one is filled in by hand.
    return {
      ...base,
      useExistingFilm: false,
      selectedFilmId: '',
      customFilm: {
        brand: film.brand,
        name: film.name,
        isoSpeed: film.isoSpeed,
        colorType: film.colorType === 'slide' ? 'slide' : 'color',
      },
    };
  }
  return {
    ...base,
    // The picker's film wins: a row shared by rebrands names a sibling.
    ...(film &&
      base.useExistingFilm && {
        selectedFilmId: film.uuid,
      }),
    ...(developer &&
      base.useExistingDeveloper && {
        selectedDeveloperId: developer.uuid,
      }),
  };
};
