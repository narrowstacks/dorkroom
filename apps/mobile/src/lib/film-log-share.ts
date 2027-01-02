// Ships film-log exports through the system share sheet, always as a file (see
// `share-file.ts`). The JSON payload shape lives in `film-log-export.ts`, the CSV
// format in `film-log-csv.ts`, the GPX format in `film-log-gpx.ts`.
import * as FileSystem from 'expo-file-system/legacy';
import { Alert } from 'react-native';
import { shouldIgnoreExportTap } from '@/lib/export-tap-guard';
import { csvFileName, gpxFileName, rollToCsv } from '@/lib/film-log-csv';
import { buildRollsExport } from '@/lib/film-log-export';
import { buildRollGpx } from '@/lib/film-log-gpx';
import {
  getCameras,
  getCustomBrands,
  getCustomMounts,
  getLenses,
  getRolls,
} from '@/lib/film-log-storage';
import { cameraDisplayName } from '@/lib/gear-display';
import { shareFile } from '@/lib/share-file';
import type { FilmRoll } from '@/schemas/film-log.schema';

// Exports (JSON, CSV and GPX) live alone in one cache folder. Before each export
// every file except the one about to be written is removed (a share extension
// may still be reading the previous one), so old files never pile up.
const EXPORT_DIR = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? ''}film-log-exports/`;

// Blocks a second tap while an export is being prepared. It is cleared once
// `shareFile` has been CALLED, not when it settles: on iOS, picking a target
// and then cancelling inside it settles neither callback, so a flag cleared on
// settle could stick forever. The sheet is modal from the call on. One flag
// for every format: only one share sheet can be up at a time.
let exporting = false;
// A second tap within a second of the share call is also ignored (see
// `export-tap-guard.ts`): iOS takes
// a moment to present the sheet, and a very fast double tap could slip in.
let lastShareCall = 0;

interface ExportFile {
  fileName: string;
  contents: string;
}

/** How each format is announced to the apps in the share sheet. */
interface FileKind {
  /** "CSV", "GPX file": the thing that could not be created. */
  what: string;
  mimeType: string;
  uti: string;
}

interface RollNames {
  cameraName: string;
  lensName: (id: string | undefined) => string | undefined;
}

interface RollExport extends FileKind {
  /** The file, or a message to show when there is nothing to export. */
  build: (roll: FilmRoll, names: RollNames) => ExportFile | { empty: string };
}

function failed(what: string, error: string): void {
  if (__DEV__) console.warn(`${what} export failed`, error);
  Alert.alert('Export failed', `The ${what} could not be created. Try again.`);
}

// Writes the file to the cache and opens the share sheet with it. Never throws: a
// failure shows an alert. `build` may instead give a message to show.
async function shareExport(
  kind: FileKind,
  build: () => ExportFile | { title: string; message: string }
): Promise<void> {
  if (shouldIgnoreExportTap({ exporting, now: Date.now(), lastShareCall })) {
    return;
  }
  exporting = true;
  try {
    const file = build();
    if ('message' in file) {
      exporting = false;
      Alert.alert(file.title, file.message);
      return;
    }
    await FileSystem.makeDirectoryAsync(EXPORT_DIR, { intermediates: true });
    const existing = await FileSystem.readDirectoryAsync(EXPORT_DIR);
    // Best-effort cleanup: a file that cannot be deleted never fails the export.
    await Promise.allSettled(
      existing
        .filter((name) => name !== file.fileName)
        .map((name) =>
          FileSystem.deleteAsync(`${EXPORT_DIR}${name}`, { idempotent: true })
        )
    );
    const uri = `${EXPORT_DIR}${file.fileName}`;
    await FileSystem.writeAsStringAsync(uri, file.contents);
    const pending = shareFile(uri, {
      mimeType: kind.mimeType,
      uti: kind.uti,
      dialogTitle: file.fileName,
    });
    lastShareCall = Date.now();
    exporting = false;
    pending.catch((error) => failed(kind.what, String(error)));
  } catch (error) {
    exporting = false;
    failed(kind.what, String(error));
  }
}

function shareRollFile(rollId: string, format: RollExport): Promise<void> {
  return shareExport(format, () => {
    const roll = getRolls().find((candidate) => candidate.id === rollId);
    if (!roll) {
      return { title: 'Export failed', message: 'That roll no longer exists.' };
    }
    const camera = getCameras().find(
      (candidate) => candidate.id === roll.cameraId
    );
    const cameraName = camera ? cameraDisplayName(camera) : 'Unknown camera';
    const lensNames = new Map(getLenses().map((lens) => [lens.id, lens.name]));
    const file = format.build(roll, {
      cameraName,
      lensName: (id) => (id ? lensNames.get(id) : undefined),
    });
    if ('empty' in file) {
      return { title: 'Nothing to export', message: file.empty };
    }
    return file;
  });
}

const CSV_EXPORT: RollExport = {
  what: 'CSV',
  mimeType: 'text/csv',
  uti: 'public.comma-separated-values-text',
  build: (roll, names) => ({
    fileName: csvFileName(roll, names.cameraName),
    contents: rollToCsv(roll, names),
  }),
};

const GPX_EXPORT: RollExport = {
  what: 'GPX file',
  mimeType: 'application/gpx+xml',
  uti: 'com.topografix.gpx',
  build: (roll, names) => {
    const { gpx, waypoints } = buildRollGpx(roll, roll.shots, {
      lensName: names.lensName,
      exportedAt: new Date(),
    });
    if (waypoints === 0) {
      return { empty: 'No frame on this roll has a location.' };
    }
    return { fileName: gpxFileName(roll, names.cameraName), contents: gpx };
  },
};

const JSON_EXPORT: FileKind = {
  what: 'JSON file',
  mimeType: 'application/json',
  uti: 'public.json',
};

/** Writes the full log as pretty JSON and opens the share sheet with the file
 * (as text it could pass the size Android allows between apps). Never throws: a
 * failure shows an alert. */
export function shareRollsAsJson(): Promise<void> {
  return shareExport(JSON_EXPORT, () => {
    const payload = buildRollsExport({
      rolls: getRolls(),
      cameras: getCameras(),
      lenses: getLenses(),
      customBrands: getCustomBrands(),
      customMounts: getCustomMounts(),
      exportedAt: new Date().toISOString(),
    });
    return {
      fileName: 'dorkroom-film-log.json',
      contents: JSON.stringify(payload, null, 2),
    };
  });
}

/** Writes one roll as a CSV to the cache and opens the share sheet with it.
 * Never throws: a failure shows an alert. */
export function shareRollAsCsv(rollId: string): Promise<void> {
  return shareRollFile(rollId, CSV_EXPORT);
}

/** Writes the roll's located frames as GPX waypoints and opens the share
 * sheet with the file. Never throws: a failure shows an alert. */
export function shareRollAsGpx(rollId: string): Promise<void> {
  return shareRollFile(rollId, GPX_EXPORT);
}
