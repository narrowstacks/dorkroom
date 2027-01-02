const { readFileSync, writeFileSync } = require('node:fs');
const { IOSConfig, withFinalizedMod } = require('@expo/config-plugins');

// Makes sure the dev launcher's local network keys leave Release builds.
//
// WHY: expo-dev-launcher adds a build phase that deletes its Bonjour service and
// local network text from the built Info.plist, but the phase names no input.
// Xcode may then run it before that Info.plist is written, and the store build
// keeps both. Naming the file as an input fixes the order.
// scripts/check-store-builds.py checks the built app.
const PHASE =
  /name = "\[Expo Dev Launcher\] Strip Local Network Keys for Release";\s*inputPaths = \(\s*\);/;

module.exports = function withReleaseNetworkKeys(config) {
  return withFinalizedMod(config, [
    'ios',
    (mod) => {
      const path = IOSConfig.Paths.getPBXProjectPath(
        mod.modRequest.projectRoot
      );
      const project = readFileSync(path, 'utf8');
      if (project.includes('$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)')) return mod;
      if (!PHASE.test(project)) {
        throw new Error(
          'with-release-network-keys: the dev launcher build phase changed. Check that Release builds still drop NSLocalNetworkUsageDescription.'
        );
      }
      writeFileSync(
        path,
        project.replace(PHASE, (phase) =>
          phase.replace(
            /\(\s*\);/,
            '(\n\t\t\t\t"$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)",\n\t\t\t);'
          )
        )
      );
      return mod;
    },
  ]);
};
