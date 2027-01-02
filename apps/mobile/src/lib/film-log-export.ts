// The text "Export all data" shared until backups replaced it (#533). Nothing
// in the app writes it any more. It stays because people have these exports:
// Restore reads them (`backup/backup-format.ts`), and the tests make them here,
// with the code that shipped.
import { formatAperture, formatShutterSpeed } from '@dorkroom/logic';
import { frameLensName } from '@/lib/camera-lenses';
import { cameraDisplayName } from '@/lib/gear-display';
import type {
  Camera,
  CustomBrand,
  CustomMount,
  FilmRoll,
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
  exportedAt: string;
}

/** Pure: resolves camera/lens names onto each roll/shot so the export is portable. */
export function buildRollsExport({
  rolls,
  cameras,
  lenses,
  customBrands = [],
  customMounts = [],
  exportedAt,
}: ExportInput) {
  const cameraName = (id: string | undefined) => {
    const camera = cameras.find((candidate) => candidate.id === id);
    return camera ? cameraDisplayName(camera) : undefined;
  };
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
    rolls: rolls.map((roll) => ({
      ...roll,
      cameraName: cameraName(roll.cameraId),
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
