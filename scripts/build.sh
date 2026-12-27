#!/bin/sh
set -eu
cd "$(dirname "$0")/../game"
blood build droplets --emit cdylib --target wasm32-unknown-unknown -o ../web/droplets.wasm
