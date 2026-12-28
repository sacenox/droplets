#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
asset=""
brief=""
brief_file=""
contract=""
model=""
effort=""
budget=""
keep_stage=0

die() {
  printf 'art.sh: %s\n' "$1" >&2
  exit 1
}

usage() {
  printf 'Usage: scripts/art.sh <asset> (--brief <text> | --brief-file <path>) [--contract <path>] [--model <name>] [--effort <level>] [--budget <usd>] [--keep-stage]\n' >&2
  exit 2
}

while [ $# -gt 0 ]; do
  case "$1" in
    --brief) [ $# -ge 2 ] || usage; brief=$2; shift 2 ;;
    --brief-file) [ $# -ge 2 ] || usage; brief_file=$2; shift 2 ;;
    --contract) [ $# -ge 2 ] || usage; contract=$2; shift 2 ;;
    --model) [ $# -ge 2 ] || usage; model=$2; shift 2 ;;
    --effort) [ $# -ge 2 ] || usage; effort=$2; shift 2 ;;
    --budget) [ $# -ge 2 ] || usage; budget=$2; shift 2 ;;
    --keep-stage) keep_stage=1; shift ;;
    -h|--help) usage ;;
    -*) die "unknown option $1. Run scripts/art.sh --help." ;;
    *)
      [ -z "$asset" ] || die "unexpected argument $1. Pass a single asset name."
      asset=$1
      shift
      ;;
  esac
done

[ -n "$asset" ] || usage
[[ "$asset" =~ ^[a-z0-9][a-z0-9_-]*$ ]] || die "invalid asset name '$asset'. Use lowercase letters, digits, hyphens, or underscores."

if [ -n "$brief_file" ]; then
  [ -f "$brief_file" ] || die "brief file '$brief_file' not found. Pass an existing file."
  brief=$(cat "$brief_file")
fi
[ -n "$brief" ] || die "missing brief. Pass --brief or --brief-file."

contract_text=""
if [ -n "$contract" ]; then
  [ -f "$contract" ] || die "contract file '$contract' not found. Pass an existing file."
  contract_text=$(cat "$contract")
fi

stage=$(mktemp -d "${TMPDIR:-/tmp}/droplets-art-${asset}.XXXXXX")
cleanup() {
  if [ "$keep_stage" -eq 1 ]; then
    printf 'Stage kept at %s\n' "$stage" >&2
  else
    chmod -R u+w "$stage" 2>/dev/null || true
    rm -rf "$stage"
  fi
}
trap cleanup EXIT

mkdir -p "$stage/docs" "$stage/scripts" "$stage/art" "$stage/build" "$stage/web/models"
cp -a "$repo/docs/concepts" "$stage/docs/concepts"
chmod -R a-w "$stage/docs/concepts"
cp -a "$repo/scripts/baku.sh" "$stage/scripts/baku.sh"
chmod 555 "$stage/scripts/baku.sh"
if [ -f "$repo/scripts/tool.sh" ]; then
  cp -a "$repo/scripts/tool.sh" "$stage/scripts/tool.sh"
  chmod 555 "$stage/scripts/tool.sh"
fi
if [ -d "$repo/tools" ]; then
  cp -a "$repo/tools" "$stage/tools"
  chmod -R a-w "$stage/tools"
fi
for seed in droplets-tool environment-parts.blend lamp-parts.blend clay.blend; do
  [ -f "$repo/build/$seed" ] && cp -a "$repo/build/$seed" "$stage/build/$seed"
done
if [ -d "$repo/art" ]; then
  cp -a "$repo/art/." "$stage/art/"
fi
mkdir -p "$stage/art/$asset"
chmod -R a-w "$stage/art"
chmod -R u+w "$stage/art/$asset"

system_prompt=$(cat "$repo/scripts/art-prompt.txt")
system_prompt="${system_prompt}"$'\n\n'"Assigned asset: ${asset}"$'\n'"Writable paths: art/${asset}/, web/models/${asset}*.glb, build/"

full_prompt="Asset: ${asset}"$'\n\n'"Task:"$'\n'"${brief}"
if [ -n "$contract_text" ]; then
  full_prompt="${full_prompt}"$'\n\n'"Technical contract:"$'\n'"${contract_text}"
fi

before_status=$(git -C "$repo" status --porcelain)

cmd=(
  claude -p
  --append-system-prompt "$system_prompt"
  --tools "Read,Edit,Write,Glob,Grep,Bash"
  --allowedTools "Read,Glob,Grep,Edit,Write,Bash"
  --disallowedTools "Bash(git *),WebFetch,WebSearch"
  --permission-mode dontAsk
  --strict-mcp-config
  --no-session-persistence
  --no-chrome
  --disable-slash-commands
)
[ -n "$model" ] && cmd+=(--model "$model")
[ -n "$effort" ] && cmd+=(--effort "$effort")
[ -n "$budget" ] && cmd+=(--max-budget-usd "$budget")
cmd+=("$full_prompt")

(cd "$stage" && "${cmd[@]}")

after_status=$(git -C "$repo" status --porcelain)
if [ "$before_status" != "$after_status" ]; then
  keep_stage=1
  printf 'art.sh: repository changed outside staging while claude ran. Aborting sync.\n' >&2
  git -C "$repo" status --short >&2
  exit 1
fi

if [ -z "$(find "$stage/art/$asset" -mindepth 1 -print -quit)" ]; then
  keep_stage=1
  die "stage art/$asset holds no files. Inspect $stage and rerun."
fi

mkdir -p "$repo/art/$asset" "$repo/web/models" "$repo/build"
rm -rf "$repo/art/$asset"
cp -a "$stage/art/$asset" "$repo/art/$asset"

synced_glbs=()
shopt -s nullglob
for glb in "$stage/web/models/${asset}.glb" "$stage/web/models/${asset}"-*.glb; do
  [ -f "$glb" ] || continue
  cp -a "$glb" "$repo/web/models/"
  synced_glbs+=("web/models/$(basename "$glb")")
done

synced_builds=()
for out in "$stage/build/"*; do
  [ -e "$out" ] || continue
  base=$(basename "$out")
  case "$base" in
    droplets-tool|environment-parts.blend|lamp-parts.blend|clay.blend) continue ;;
  esac
  cp -a "$out" "$repo/build/"
  synced_builds+=("build/$base")
done
shopt -u nullglob

if [ "$asset" = "droplet" ] && [ ${#synced_glbs[@]} -gt 0 ]; then
  (cd "$repo/game" && blood test)
fi

printf 'Synced art/%s/\n' "$asset"
for f in "${synced_glbs[@]}"; do printf 'Synced %s\n' "$f"; done
for f in "${synced_builds[@]}"; do printf 'Synced %s\n' "$f"; done
