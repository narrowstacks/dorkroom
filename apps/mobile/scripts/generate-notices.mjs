// Writes src/lib/licenses/notices.json: the license of every library inside
// the two apps, for the Open-source licenses screen.
//
// Run from apps/mobile after adding or removing a dependency:
//
//   bunx expo export --platform ios --source-maps --no-bytecode --output-dir /tmp/notices/ios
//   bunx expo export --platform android --source-maps --no-bytecode --output-dir /tmp/notices/android
//   node scripts/generate-notices.mjs /tmp/notices
//   bun fmt src/lib/licenses/notices.json
//
// JavaScript packages come from the bundles' source maps, so build tools are
// left out. scripts/third-party/native.json adds the libraries only native code
// pulls in (CocoaPods, Gradle); that list is kept by hand. Packages that ship
// no license file use a copy from their repository in scripts/third-party/licenses.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..');
const REPO = join(APP, '..', '..');
const OUT = join(APP, 'src', 'lib', 'licenses', 'notices.json');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const native = readJson(join(HERE, 'third-party', 'native.json'));

const exportsDir = process.argv[2];
if (!exportsDir)
  throw new Error('Pass the folder that holds ios/ and android/');

/** The npm packages a platform's bundle was built from. */
function bundledPackages(platform) {
  const root = join(exportsDir, platform);
  const maps = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.map')
  );
  if (maps.length === 0) throw new Error(`No source map in ${root}`);
  const names = new Set();
  for (const map of maps) {
    for (const source of readJson(join(root, map)).sources) {
      const match = /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(source ?? '');
      if (match) names.add(match[1]);
    }
  }
  return names;
}

function packageDir(name) {
  const dir = [APP, REPO]
    .map((base) => join(base, 'node_modules', name))
    .find((path) => existsSync(join(path, 'package.json')));
  if (!dir) throw new Error(`${name} is not installed`);
  return dir;
}

const clean = (text) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');

const copiedText = (id) =>
  clean(
    readFileSync(join(HERE, 'third-party', 'licenses', `${id}.txt`), 'utf8')
  );

function packageText(name, dir) {
  const files = readdirSync(dir).filter((file) =>
    /^(licen[cs]e|copying|notice)/i.test(file)
  );
  if (files.length > 0) {
    return files
      .map((file) => clean(readFileSync(join(dir, file), 'utf8')))
      .join('\n\n');
  }
  const id = native.packageLicenses[name];
  if (!id)
    throw new Error(`${name} has no license file; add it to native.json`);
  return copiedText(id);
}

const texts = [];
const textIndexes = new Map();
function textIndex(text) {
  const key = text.replace(/\s+/g, ' ');
  if (!textIndexes.has(key)) {
    textIndexes.set(key, texts.length);
    texts.push(text);
  }
  return textIndexes.get(key);
}

const platforms = {
  ios: bundledPackages('ios'),
  android: bundledPackages('android'),
};
for (const platform of ['ios', 'android']) {
  for (const name of [
    ...native.linkedPackages.both,
    ...native.linkedPackages[platform],
  ]) {
    platforms[platform].add(name);
  }
}

const libraries = [...new Set([...platforms.ios, ...platforms.android])].map(
  (name) => {
    const dir = packageDir(name);
    const onIos = platforms.ios.has(name);
    const onAndroid = platforms.android.has(name);
    return {
      name,
      license: readJson(join(dir, 'package.json')).license,
      on: onIos && onAndroid ? 'both' : onIos ? 'ios' : 'android',
      text: textIndex(packageText(name, dir)),
    };
  }
);
for (const { text, ...library } of native.libraries) {
  libraries.push({ ...library, text: textIndex(copiedText(text)) });
}
libraries.sort((a, b) =>
  a.name.replace(/^[@{]/, '').localeCompare(b.name.replace(/^[@{]/, ''), 'en')
);

// The app's own terms come first. The license asks that a copy travels with it.
const own = {
  name: 'Dorkroom',
  license: 'AGPL-3.0-only with an app store exception',
  on: 'both',
  text: textIndex(
    ['LICENSE-EXCEPTION', 'LICENSE']
      .map((file) => clean(readFileSync(join(REPO, file), 'utf8')))
      .join('\n\n\n')
  ),
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  `${JSON.stringify({ libraries: [own, ...libraries], texts }, null, 2)}\n`
);
process.stdout.write(
  `${libraries.length + 1} entries, ${texts.length} texts\n`
);
