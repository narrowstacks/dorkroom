#!/usr/bin/env bash
# Prints the id of the newest iOS 26 Simulator of the given phone, or of another
# iPhone 17 if the runner has none. Usage: simulator-udid.sh [phone name]
set -euo pipefail
xcrun simctl list devices available -j | python3 -c '
import json, sys
wanted = sys.argv[1]
devices = json.load(sys.stdin)["devices"]
phones = [(r, d) for r, ds in devices.items() if "iOS-26" in r for d in ds if d["name"].startswith("iPhone 17")]
print(sorted(phones, key=lambda p: (p[0], p[1]["name"] == wanted))[-1][1]["udid"])' "${1:-iPhone 17}"
