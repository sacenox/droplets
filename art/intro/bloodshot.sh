#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")/../.." && pwd)
export DROPLETS_ROOT="$here"
export BLOODSHOT_ROOT="${BLOODSHOT_ROOT:-$here/../bloodshot}"
command=$1
shift
staged="$BLOODSHOT_ROOT/src/examples/flagship/droplets_intro.blood"
cmp -s "$here/art/intro/film.blood" "$staged" 2>/dev/null || cp "$here/art/intro/film.blood" "$staged"
cd "$BLOODSHOT_ROOT"
exec ./scripts/bloodshot "$command" droplets_intro "$@"
