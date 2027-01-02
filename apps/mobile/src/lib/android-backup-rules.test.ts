import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('photo folders left out of the cloud backup', () => {
  it('are the ones the app writes', () => {
    const plugin = read('plugins/with-android-backup-rules/index.js');
    for (const [folder, source] of [
      ['film-log/', 'src/lib/film-log-photos.ts'],
      ['film-log-safety', 'src/lib/backup/device.ts'],
      ['negative-inverter', 'src/lib/inverter-session-storage.ts'],
    ]) {
      expect(read(source)).toContain(folder);
      expect(plugin).toContain(folder);
    }
  });
});
