// The film log's collections: the MMKV key of each and the schema its records
// must pass. Pure, so the backup format and its tests can use the list without
// the store. Everything that must cover the whole log (the store's migration,
// the backup) derives from here, so a new collection cannot be left out of one.
import type { z } from 'zod';
import {
  cameraSchema,
  customBrandSchema,
  customMountSchema,
  filmRollSchema,
  filmStockSchema,
  lensSchema,
} from '@/schemas/film-log.schema';

export const KEYS = {
  rolls: 'rolls',
  cameras: 'cameras',
  lenses: 'lenses',
  customFilms: 'customFilms',
  customBrands: 'customBrands',
  customMounts: 'customMounts',
} as const;

export type CollectionKey = (typeof KEYS)[keyof typeof KEYS];

// Every collection in the store, so one added to KEYS without a schema here
// does not compile and cannot be left out of a migration or a backup.
export const SCHEMAS = {
  rolls: filmRollSchema,
  cameras: cameraSchema,
  lenses: lensSchema,
  customFilms: filmStockSchema,
  customBrands: customBrandSchema,
  customMounts: customMountSchema,
} satisfies Record<CollectionKey, z.ZodType>;

export const COLLECTION_KEYS: readonly CollectionKey[] = Object.values(KEYS);

export type PerCollection<T> = Record<CollectionKey, T>;

/** One value per collection. */
export function perCollection<T>(make: (key: CollectionKey) => T) {
  return {
    rolls: make('rolls'),
    cameras: make('cameras'),
    lenses: make('lenses'),
    customFilms: make('customFilms'),
    customBrands: make('customBrands'),
    customMounts: make('customMounts'),
  } satisfies PerCollection<T>;
}
