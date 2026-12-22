/**
 * Zod schemas for runtime validation of API responses.
 * Built with `zod/mini`, whose functional API tree-shakes to a fraction of
 * classic zod: the home page loads this module for its stats counts.
 * These provide defense-in-depth validation to ensure API data integrity.
 */
import * as z from 'zod/mini';

/**
 * Schema for raw dilution data from API.
 * Note: API is inconsistent - some dilutions have id as number, others as string.
 * Some use 'dilution' field, others use 'ratio' field.
 */
export const rawDilutionSchema = z.object({
  id: z.union([z.number(), z.string()]),
  name: z.optional(z.string()),
  dilution: z.optional(z.string()),
  ratio: z.optional(z.string()),
});

/**
 * A former slug + display name for a film that was renamed or rebranded.
 * Carrying the display name alongside the slug avoids lossy slug->title
 * heuristics in the UI (e.g. "Tri-X" vs "Tri X").
 */
export const filmAliasSchema = z.object({ slug: z.string(), name: z.string() });

/**
 * Schema for raw film data from API (snake_case).
 * Note: manufacturer_notes comes as a PostgreSQL array string format, not JSON array
 */
export const rawFilmSchema = z.object({
  id: z.number(),
  uuid: z.string(),
  slug: z.string(),
  brand: z.string(),
  name: z.string(),
  color_type: z.string(),
  iso_speed: z.number(),
  grain_structure: z.nullable(z.string()),
  // Null on rows created by the admin batch import; the client maps it to ''.
  description: z.nullable(z.string()),
  manufacturer_notes: z.nullable(z.string()), // PostgreSQL array format string
  reciprocity_failure: z.nullable(z.string()),
  discontinued: z.boolean(),
  static_image_url: z.nullable(z.string()),
  /** Who took the packaging photo, and its licence. Null when unknown. */
  image_credit: z._default(z.nullable(z.string()), null),
  /** Page (or file) the packaging photo came from. Null when unknown. */
  image_source_url: z._default(z.nullable(z.string()), null),
  aliases: z._default(z.array(filmAliasSchema), []),
  base_film_slug: z.nullable(z.string()),
  date_added: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

/**
 * Schema for raw developer data from API (snake_case).
 */
export const rawDeveloperSchema = z.object({
  id: z.number(),
  uuid: z.string(),
  slug: z.string(),
  name: z.string(),
  manufacturer: z.string(),
  type: z.string(),
  // Null on rows created by the admin batch import; the client maps it to ''.
  description: z.nullable(z.string()),
  film_or_paper: z.boolean(),
  dilutions: z.array(rawDilutionSchema),
  mixing_instructions: z.nullable(z.string()),
  storage_requirements: z.nullable(z.string()),
  safety_notes: z.nullable(z.string()),
  /** Who took the packaging photo, and its licence. Null when unknown. */
  image_credit: z._default(z.nullable(z.string()), null),
  /** Page (or file) the packaging photo came from. Null when unknown. */
  image_source_url: z._default(z.nullable(z.string()), null),
  created_at: z.string(),
  updated_at: z.string(),
});

/**
 * Schema for raw combination data from API (snake_case).
 * Note: Many fields can be null, dilution_id is a string, tags is an array
 */
export const rawCombinationSchema = z.object({
  id: z.number(),
  uuid: z.string(),
  name: z.nullable(z.string()),
  film_stock: z.string(),
  developer: z.string(),
  shooting_iso: z.number(),
  dilution_id: z.nullable(z.string()), // String in API, not number
  custom_dilution: z.nullable(z.string()),
  temperature_celsius: z.number(),
  time_minutes: z.number(),
  agitation_method: z.nullable(z.string()),
  push_pull: z.nullable(z.number()),
  tags: z.nullable(z.array(z.string())), // Array, not string
  notes: z.nullable(z.string()),
  info_source: z.nullable(z.string()),
  created_at: z.string(),
  updated_at: z.string(),
});

/**
 * Schema for stats API response.
 */
export const statsSchema = z.object({
  films: z.number(),
  developers: z.number(),
  combinations: z.number(),
});
