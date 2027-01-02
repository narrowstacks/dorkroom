import { z } from 'zod';
import { RECIPROCITY_CALCULATOR_LINK_PARAMS } from '../constants/calculator-link-params';
import { RECIPROCITY_FILM_TYPES } from '../constants/reciprocity';
import {
  DEFAULT_RECIPROCITY_CUSTOM_FACTOR,
  DEFAULT_RECIPROCITY_METERED_TIME,
  RECIPROCITY_CALCULATOR_DEFAULTS,
} from '../constants/reciprocity-calculator-defaults';
import {
  RECIPROCITY_STORAGE_KEY,
  type ReciprocityFormState,
} from '../types/reciprocity';
import { defineCalculatorLink } from '../utils/calculator-url-params';
import { definePersistedCalculator } from '../utils/persisted-calculator';
import { parseReciprocityTime } from '../utils/reciprocity-calculations';
import { reciprocityFactorValidator } from './validators';

/** Field schema for `meteredTime`, shared with localStorage hydration validation. */
export const reciprocityMeteredTimeSchema = z
  .string()
  .min(1, 'Please enter a metered time')
  .refine((value) => {
    const trimmed = value.trim();
    // Check if it matches time format: one or more unit groups (number + optional decimal + optional spaces + unit [s/m/h]) with optional spaces between groups
    // Examples: "30s", "1m30s", "2h", "1.5m", "1,5m", "1h 30m 45s", "1 h 30 m"
    // "," is a decimal separator too, matching parseReciprocityTime (#373).
    // parseReciprocityTime also refuses a repeated unit ("30s 30s").
    if (
      /^(\d+(?:[.,]\d+)?\s*[smh])(\s*\d+(?:[.,]\d+)?\s*[smh])*$/i.test(trimmed)
    )
      return parseReciprocityTime(trimmed) !== null;
    // Check if it's a plain number (assume seconds)
    if (/^\d+(?:[.,]\d+)?$/.test(trimmed)) return true;
    return false;
  }, 'Enter time in format like "30s", "1m30s", "2h", or "1h 30m 45s"');

/**
 * Validation schema for Reciprocity Calculator Form
 * Supports time format parsing: "30s", "1m30s", "2h", etc.
 */
export const reciprocityCalculatorSchema = z.object({
  filmType: z.string().min(1, 'Please select a film type'),

  customFactor: reciprocityFactorValidator().optional().default(1.3),

  meteredTime: reciprocityMeteredTimeSchema,
});

const filmTypeValues = new Set(
  RECIPROCITY_FILM_TYPES.map((film) => film.value)
);

/**
 * Per-field bounds for restoring the Reciprocity Calculator from localStorage.
 *
 * Stricter than the form schema in two places, because hydration has none of
 * the form's guarantees: `filmType` must be a member of the film list the
 * calculator looks factors up in (the form only needs a non-empty string, as
 * the select can never produce anything else), and `customFactor` is required
 * (the form's is optional-with-default, which would accept `undefined`).
 */
export const reciprocityPersistedFieldSchemas = {
  filmType: z.string().refine((value) => filmTypeValues.has(value)),
  meteredTime: reciprocityMeteredTimeSchema,
  customFactor: reciprocityFactorValidator(),
};

/** The reciprocity calculator's form defaults. */
export const RECIPROCITY_FORM_DEFAULTS: ReciprocityFormState = {
  filmType: RECIPROCITY_CALCULATOR_DEFAULTS.filmType,
  meteredTime: DEFAULT_RECIPROCITY_METERED_TIME,
  customFactor: DEFAULT_RECIPROCITY_CUSTOM_FACTOR,
};

/** Storage key, persist keys, hydration validators and defaults for the form. */
export const reciprocityCalculatorPersistence = definePersistedCalculator(
  RECIPROCITY_STORAGE_KEY,
  reciprocityPersistedFieldSchemas,
  RECIPROCITY_FORM_DEFAULTS
);

/** Link that opens the reciprocity calculator pre-filled (params: `RECIPROCITY_CALCULATOR_LINK_PARAMS`). */
export const reciprocityCalculatorLink = defineCalculatorLink(
  reciprocityCalculatorPersistence,
  RECIPROCITY_CALCULATOR_LINK_PARAMS
);

export type ReciprocityCalculatorFormData = z.infer<
  typeof reciprocityCalculatorSchema
>;
