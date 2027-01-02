// The text "Export all data" shared until backups replaced it (#533). Nothing
// in the app writes it any more. It stays because people have these exports:
// Restore reads them (`backup/backup-format.ts`), and the tests make them here,
// with the code that shipped.
import { formatAperture, formatShutterSpeed } from '@dorkroom/logic';
import { frameLensName } from '@/lib/camera-lenses';
import { rollCameraName } from '@/lib/gear-display';
import type {
  Camera,
  CustomBrand,
  CustomMount,
  FilmRoll,
  FilmStock,
  Lens,
} from '@/schemas/film-log.schema';

export const FILM_LOG_EXPORT_VERSION = 1;

interface ExportInput {
  rolls: FilmRoll[];
  cameras: Camera[];
  lenses: Lens[];
  /** Brands and mounts the user added (#733); absent in older exports. */
  customBrands?: CustomBrand[];
  customMounts?: CustomMount[];
  /** Films the user added; absent in older exports. */
  customFilms?: FilmStock[];
  exportedAt: string;
}

/** Pure: resolves camera/lens names onto each roll/shot so the export is portable. */
export function buildRollsExport({
  rolls,
  cameras,
  lenses,
  customBrands = [],
  customMounts = [],
  customFilms = [],
  exportedAt,
}: ExportInput) {
  const lensName = (id: string) => lenses.find((lens) => lens.id === id)?.name;

  return {
    app: 'dorkroom',
    kind: 'film-log',
    version: FILM_LOG_EXPORT_VERSION,
    exportedAt,
    cameras,
    lenses,
    customBrands,
    customMounts,
    customFilms,
    rolls: rolls.map((roll) => ({
      ...roll,
      cameraName: rollCameraName(roll, cameras),
      shots: roll.shots.map((shot) => ({
        ...shot,
        lensName: frameLensName(shot, lensName),
        apertureLabel:
          shot.aperture !== undefined
            ? formatAperture(shot.aperture)
            : undefined,
        shutterLabel:
          shot.shutterSpeed !== undefined
            ? formatShutterSpeed(shot.shutterSpeed)
            : undefined,
      })),
    })),
  };
}
