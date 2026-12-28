#!/bin/sh
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
bin="$root/build/droplets-tool"
mkdir -p "$root/build"
if [ ! -x "$bin" ] || [ -n "$(find "$root/tools" -name '*.blood' -newer "$bin" 2>/dev/null)" ]; then
    (cd "$root/tools" && blood build -o "$bin")
fi
exec "$bin" "$@"
