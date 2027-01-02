#!/usr/bin/env bash
# Prints captured screens into the job log as base64 WebP, so a run can be
# reviewed from its log alone. Usage: print-captures.sh <folder> [width]
set -uo pipefail
dir="$1"
width="${2:-420}"
find "$dir" -name '*.png' | sort | while read -r file; do
  name="$(basename "$file" .png)"
  out="$(mktemp).webp"
  if command -v cwebp >/dev/null 2>&1; then
    cwebp -quiet -q 60 -resize "$width" 0 "$file" -o "$out" || continue
  else
    continue
  fi
  echo "@@capture $name"
  base64 <"$out" | tr -d '\n' | fold -w 4000
  echo
  echo "@@end"
done
