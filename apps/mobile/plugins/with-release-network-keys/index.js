const { readFileSync, writeFileSync } = require('node:fs');
const { dirname, join, relative } = require('node:path');
const { IOSConfig, withFinalizedMod } = require('@expo/config-plugins');

// Keeps the dev launcher's local network keys out of Release builds.
//
// WHY: expo-dev-launcher writes a Bonjour service and a local network text to
// Info.plist, and adds a build phase that deletes them from the built app. The
// phase names no input, so Xcode may run it before that file is written, and the
// store build keeps both. Naming the file as an input makes a build cycle. So
// Release gets its own copy of Info.plist without the two keys, and no order
// matters. EAS sets the version in the file that the build configuration names.
// scripts/check-store-builds.py checks the built app.
const KEY = (name, value) =>
  new RegExp(`\\n[ \\t]*<key>${name}</key>\\s*${value}`);
const BONJOUR = KEY(
  'NSBonjourServices',
  '<array>\\s*<string>_expo\\._tcp\\.?</string>\\s*</array>'
);
const USAGE = KEY(
  'NSLocalNetworkUsageDescription',
  '<string>Expo Dev Launcher[^<]*</string>'
);

function withoutNetworkKeys(plist) {
  if (!BONJOUR.test(plist) || !USAGE.test(plist)) {
    throw new Error(
      'with-release-network-keys: the dev launcher keys in Info.plist changed. Check that Release builds still drop them.'
    );
  }
  return plist.replace(BONJOUR, '').replace(USAGE, '');
}

module.exports = function withReleaseNetworkKeys(config) {
  return withFinalizedMod(config, [
    'ios',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      const source = IOSConfig.Paths.getInfoPlistPath(projectRoot);
      const release = join(dirname(source), 'Info-Release.plist');
      writeFileSync(release, withoutNetworkKeys(readFileSync(source, 'utf8')));

      const path = IOSConfig.Paths.getPBXProjectPath(projectRoot);
      const project = readFileSync(path, 'utf8');
      const from = relative(platformProjectRoot, source);
      const to = relative(platformProjectRoot, release);
      let changed = 0;
      // One block per build configuration, closed by its name.
      const updated = project.replace(
        /isa = XCBuildConfiguration;[\s\S]*?name = (\w+);/g,
        (block, name) => {
          const line = `INFOPLIST_FILE = ${from};`;
          if (name !== 'Release' || !block.includes(line)) return block;
          changed += 1;
          return block.replace(line, `INFOPLIST_FILE = "${to}";`);
        }
      );
      if (changed === 0 && !project.includes(`INFOPLIST_FILE = "${to}";`)) {
        throw new Error(
          'with-release-network-keys: no Release configuration uses Info.plist.'
        );
      }
      writeFileSync(path, updated);
      return mod;
    },
  ]);
};
