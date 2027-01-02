const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const {
  withAndroidManifest,
  withDangerousMod,
} = require('@expo/config-plugins');

// Keeps photos out of Android's automatic cloud backup.
//
// WHY: Google stops backing an app up once its data passes 25 MB, and says
// nothing. A few dozen frame photos pass that, and then the film log's own text
// would not be saved either. Without the photos the log always fits. Copying to
// a new phone has no such limit and still takes everything, and "Back up" in
// the app makes a file with the photos in it.
// https://developer.android.com/identity/data/autobackup
const PHOTO_FOLDERS = ['film-log/', 'film-log-safety/', 'negative-inverter/'];

const excludes = (indent) =>
  PHOTO_FOLDERS.map(
    (path) => `${indent}<exclude domain="file" path="${path}" />`
  ).join('\n');

const FILES = {
  // Android 12 and later.
  'dorkroom_data_extraction_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludes('    ')}
  </cloud-backup>
  <device-transfer />
</data-extraction-rules>
`,
  // Android 11 and earlier, where one list covers both.
  'dorkroom_backup_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${excludes('  ')}
</full-backup-content>
`,
};

module.exports = function withAndroidBackupRules(config) {
  const withFiles = withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = join(
        mod.modRequest.platformProjectRoot,
        'app/src/main/res/xml'
      );
      mkdirSync(folder, { recursive: true });
      for (const [name, text] of Object.entries(FILES)) {
        writeFileSync(join(folder, name), text);
      }
      return mod;
    },
  ]);
  return withAndroidManifest(withFiles, (mod) => {
    const [application] = mod.modResults.manifest.application;
    application.$['android:dataExtractionRules'] =
      '@xml/dorkroom_data_extraction_rules';
    application.$['android:fullBackupContent'] = '@xml/dorkroom_backup_rules';
    return mod;
  });
};
