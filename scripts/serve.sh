#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
exec python3 -m http.server "${1:-4188}" --bind 127.0.0.1 -d web
