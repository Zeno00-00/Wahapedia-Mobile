#!/usr/bin/env bash
# Refresh Wahapedia CSV data into ./data/.
# Usage: bash scripts/update-data.sh
set -euo pipefail

BASE_URL="https://wahapedia.ru/wh40k10ed"
OUT_DIR="$(dirname "$0")/../data"
mkdir -p "$OUT_DIR"

FILES=(
  Factions Source Last_update
  Datasheets Datasheets_models Datasheets_wargear
  Datasheets_abilities Datasheets_keywords Datasheets_unit_composition
  Datasheets_models_cost Datasheets_options Datasheets_leader
  Datasheets_stratagems Datasheets_detachment_abilities
  Abilities Stratagems Enhancements Detachment_abilities
)

fail=0
for f in "${FILES[@]}"; do
  tmp="$OUT_DIR/$f.csv.tmp"
  code=$(curl -sL --retry 3 --retry-delay 2 -o "$tmp" -w "%{http_code}" "$BASE_URL/$f.csv")
  if [[ "$code" != "200" ]]; then
    echo "FAIL $f.csv (HTTP $code)"
    rm -f "$tmp"
    fail=1
    continue
  fi
  size=$(wc -c < "$tmp")
  if [[ "$size" -lt 100 ]]; then
    echo "FAIL $f.csv (size $size bytes, likely error page)"
    rm -f "$tmp"
    fail=1
    continue
  fi
  mv "$tmp" "$OUT_DIR/$f.csv"
  echo "ok   $f.csv ($size bytes)"
done

if [[ $fail -ne 0 ]]; then
  echo ""
  echo "One or more files failed. Existing files left in place."
  exit 1
fi

echo ""
echo "Last update timestamp from Wahapedia:"
cat "$OUT_DIR/Last_update.csv"
