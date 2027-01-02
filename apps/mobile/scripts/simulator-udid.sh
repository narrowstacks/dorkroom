#!/usr/bin/env bash
# Prints the id of the newest iOS 26 iPhone 17 Simulator on a CI runner.
set -euo pipefail
xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
phones = [(r, d) for r, ds in devices.items() if "iOS-26" in r for d in ds if d["name"].startswith("iPhone 17")]
print(sorted(phones, key=lambda p: (p[0], p[1]["name"] == "iPhone 17"))[-1][1]["udid"])'
