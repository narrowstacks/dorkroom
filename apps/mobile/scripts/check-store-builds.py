#!/usr/bin/env python3
"""Checks the built apps against what the stores are told about them.

Usage: check-store-builds.py <app-release.apk> <Dorkroom-simulator.zip>

Reads the finished builds, so it also sees what libraries merge in, which the
source cannot show. The expected values are in store-rules.json. When one
changes on purpose, change docs/store-listing.md and docs/app-privacy.md too.
"""

import json
import os
import plistlib
import re
import struct
import subprocess
import sys
import zipfile
from pathlib import Path

RULES = json.loads(Path(__file__).with_name("store-rules.json").read_text())
PAGE = 16 * 1024
problems = []


def check(ok, message):
    print(("ok    " if ok else "FAIL  ") + message)
    if not ok:
        problems.append(message)


def same(found, expected, what):
    extra, missing = sorted(found - expected), sorted(expected - found)
    check(not extra and not missing, f"{what} (extra: {extra}, missing: {missing})")


def build_tool(name):
    tools = Path(os.environ["ANDROID_HOME"], "build-tools").glob(f"*/{name}")
    by_version = lambda p: [int(n) for n in re.findall(r"\d+", p.parent.name)]
    return str(max(tools, key=by_version))


def load_alignments(elf):
    """The p_align of every PT_LOAD segment of a 64-bit little-endian ELF."""
    offset, size, count = (
        struct.unpack_from("<Q", elf, 32)[0],
        struct.unpack_from("<H", elf, 54)[0],
        struct.unpack_from("<H", elf, 56)[0],
    )
    headers = (offset + i * size for i in range(count))
    return [
        struct.unpack_from("<Q", elf, at + 48)[0]
        for at in headers
        if struct.unpack_from("<I", elf, at)[0] == 1
    ]


def check_android(apk):
    rules = RULES["android"]
    badging = subprocess.run(
        [build_tool("aapt2"), "dump", "badging", apk],
        check=True, capture_output=True, text=True,
    ).stdout
    found = set(re.findall(r"^uses-permission[^:]*: name='([^']+)'", badging, re.M))
    same(found, set(rules["permissions"]), "Android permissions")
    target = int(re.search(r"targetSdkVersion:'(\d+)'", badging).group(1))
    check(target >= rules["minimumTargetSdk"], f"Android target API level {target}")
    check("application-debuggable" not in badging, "Android build is not debuggable")

    manifest = subprocess.run(
        [build_tool("aapt2"), "dump", "xmltree", "--file", "AndroidManifest.xml", apk],
        check=True, capture_output=True, text=True,
    ).stdout
    check("foregroundServiceType" not in manifest, "Android has no typed foreground service")

    zipped = subprocess.run(
        [build_tool("zipalign"), "-c", "-P", "16", "4", apk], capture_output=True
    )
    check(zipped.returncode == 0, "Android libraries sit on 16 KB boundaries in the APK")
    with zipfile.ZipFile(apk) as files:
        libraries = [n for n in files.namelist() if re.match(r"lib/(arm64-v8a|x86_64)/", n)]
        small = [n for n in libraries if min(load_alignments(files.read(n))) < PAGE]
    check(bool(libraries) and not small, f"{len(libraries)} Android libraries support 16 KB pages {small}")


def accessed_apis(files, path):
    manifest = plistlib.loads(files.read(path))
    return {a["NSPrivacyAccessedAPIType"] for a in manifest["NSPrivacyAccessedAPITypes"]}


def check_ios(archive):
    rules = RULES["ios"]
    app, widgets = "Dorkroom.app/", "Dorkroom.app/PlugIns/ExpoWidgetsTarget.appex/"
    with zipfile.ZipFile(archive) as files:
        names = set(files.namelist())
        info = plistlib.loads(files.read(app + "Info.plist"))
        usage = {key for key in info if key.endswith("UsageDescription")}
        same(usage, set(rules["usageStrings"]), "iOS usage strings")
        default = [k for k in usage if info[k].startswith("Allow ")]
        check(not default, f"iOS usage strings are the app's own {default}")
        same(set(info.get("UIBackgroundModes", [])), set(rules["backgroundModes"]), "iOS background modes")
        check("NSBonjourServices" not in info, "iOS build looks for no local servers")
        check(info.get("ITSAppUsesNonExemptEncryption") is False, "iOS export compliance answer")
        for bundle in (app, widgets):
            path = bundle + "PrivacyInfo.xcprivacy"
            check(path in names, f"{path} exists")
            if path in names:
                check(
                    "NSPrivacyAccessedAPICategoryUserDefaults" in accessed_apis(files, path),
                    f"{path} declares UserDefaults",
                )
        extension = plistlib.loads(files.read(widgets + "Info.plist"))
        for key in ("CFBundleShortVersionString", "CFBundleVersion"):
            check(extension.get(key) == info.get(key), f"{key} is the same in the app and its widgets")


if __name__ == "__main__":
    check_android(sys.argv[1])
    check_ios(sys.argv[2])
    sys.exit(1 if problems else 0)
