#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/tiers

tab() {
  timeout 30 agent-browser --session droplets-tiers --args --use-angle=vulkan,--enable-features=Vulkan,--ignore-gpu-blocklist,--enable-gpu "$@"
}

cleanup() {
  tab close >/dev/null 2>&1 || true
}
trap cleanup EXIT

tab set viewport 640 360 >/dev/null
tab open "http://127.0.0.1:4188/?level=1&warmup=180" >/dev/null
tab eval 'new Promise(r => { const wait = () => document.getElementById("loader") ? setTimeout(wait, 100) : requestAnimationFrame(() => requestAnimationFrame(r)); wait(); })' >/dev/null

capture_tier() {
  tier_name="$1"
  start_lvl="$2"
  end_lvl="$3"
  files=""
  lvl="$start_lvl"
  while [ "$lvl" -le "$end_lvl" ]; do
    if [ "$lvl" -gt 1 ]; then
      tab eval 'window.dispatchEvent(new KeyboardEvent("keydown", { key: "]" })); new Promise(r => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 120))' >/dev/null
    fi
    padded=$(printf "%03d" "$lvl")
    out="build/tiers/lvl-${padded}.png"
    tab screenshot "$out" >/dev/null
    files="$files $out"
    lvl=$((lvl + 1))
  done
  magick montage $files -tile 6x5 -geometry 480x270+4+4 -background "#11100e" "build/tier-${tier_name}.png"
  echo "built build/tier-${tier_name}.png"
}

capture_tier fun 1 30
capture_tier tricky 31 60
capture_tier taxing 61 90
capture_tier mayhem 91 120
tab errors
