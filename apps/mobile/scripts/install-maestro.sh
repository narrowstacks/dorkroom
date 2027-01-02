#!/usr/bin/env bash
# Installs the pinned Maestro in CI, after checking its hash, and the WebP tools
# the captures are printed with. Needs GH_TOKEN and RUNNER_TEMP.
set -euo pipefail
version=2.14.0
sha256=8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500
gh release download "cli-$version" --repo mobile-dev-inc/maestro --pattern maestro.zip --dir "$RUNNER_TEMP"
echo "$sha256  $RUNNER_TEMP/maestro.zip" | shasum -a 256 -c -
unzip -q "$RUNNER_TEMP/maestro.zip" -d "$RUNNER_TEMP"
echo "$RUNNER_TEMP/maestro/bin" >>"$GITHUB_PATH"
if [ "$(uname)" = Darwin ]; then
  brew install webp >/dev/null
else
  sudo apt-get install -y -qq webp
fi
