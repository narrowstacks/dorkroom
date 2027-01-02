// The film log records this build could not read, as the user gets them out of
// the app from Settings. Pure; the share sheet is in `film-log-share.ts`.
import type { JsonValue } from '@/lib/stored-collection';

export interface UnreadableRecords {
  /** The collection: `rolls`, `cameras`, ... */
  key: string;
  /** Raw JSON, or the stored text when it is not JSON. */
  entries: string[];
}

function parsed(entry: string): JsonValue {
  try {
    return JSON.parse(entry);
  } catch {
    return entry;
  }
}

/** The records by collection, each as it was stored. */
export function buildUnreadableExport(
  records: readonly UnreadableRecords[],
  exportedAt: string
) {
  return {
    app: 'dorkroom',
    kind: 'film-log-unreadable',
    exportedAt,
    records: Object.fromEntries(
      records.map(({ key, entries }) => [key, entries.map(parsed)])
    ),
  };
}

/** The note under the Settings row, or null when everything could be read. */
export function unreadableNote(
  records: readonly UnreadableRecords[]
): string | null {
  const count = records.reduce((sum, { entries }) => sum + entries.length, 0);
  if (count === 0) return null;
  const counted =
    count === 1
      ? '1 record in your film log could not be read. It is'
      : `${count} records in your film log could not be read. They are`;
  return `${counted} kept on this device. Share to save a copy as a JSON file, which can include notes and locations.`;
}
