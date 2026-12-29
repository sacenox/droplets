#!/bin/sh
set -eu
cd "$(dirname "$0")/../game"
blood build droplets --release --opt 3 --lto full --emit cdylib --target wasm32-unknown-unknown -o ../web/droplets.wasm
chmod 644 ../web/droplets.wasm
