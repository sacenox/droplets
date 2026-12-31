#!/bin/sh
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
mkdir -p build
blood build droplets --release --opt 3 --lto full --emit cdylib --target wasm32-unknown-unknown -o web/droplets.wasm
chmod 644 web/droplets.wasm
blood build droplets_native.main --release --opt 3 --lto full -o build/droplets-native
