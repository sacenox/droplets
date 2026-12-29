#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/traps/build.sh"
mkdir -p build/maps web/models
log="build/traps-$$.log"
trap 'rm -f "$log"' EXIT
baku() { ./scripts/baku.sh "$@" > "$log" 2>&1 || { cat "$log"; exit 1; }; }

pair() {
    "$self" $1 & first=$!
    "$self" $2 & second=$!
    wait "$first"
    wait "$second"
}

surroundings() {
    [ -f build/clay.blend ] || ./art/environment/build.sh clay
    [ -f build/environment-parts.blend ] || ./art/environment/build.sh model
    [ -f build/droplet-film.blend ] || { baku run art/droplet/model/ --session "droplet-film-$$" --no-qa -- detail=film out="$PWD/build/droplet-film.blend"; baku --session "droplet-film-$$" session.shutdown; }
}
model() { baku run art/traps/model/ --session "traps-model-$$" --no-qa; baku --session "traps-model-$$" session.shutdown; }
bake() {
    baku run art/traps/game/ --session "traps-$1-$$" --no-qa -- only="$1"
    baku --session "traps-$1-$$" session.shutdown
    magick "build/maps/traps-$1-albedo.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 "build/maps/traps-$1-albedo.jpg"
    magick "build/maps/traps-$1-normal.png" -alpha off -strip -sampling-factor 4:4:4 -quality 90 "build/maps/traps-$1-normal.jpg"
    for map in roughness metallic; do
        magick "build/maps/traps-$1-$map.png" -alpha off -colorspace Gray -resize 50% -depth 8 -strip "build/maps/traps-$1-$map-game.png"
    done
    if [ "$1" = brine ]; then
        magick build/maps/traps-brine-normal.png -alpha off -depth 8 -strip PNG24:build/maps/traps-brine-normal-game.png
    fi
    if [ "$1" = coils ]; then
        magick build/maps/traps-coils-emission.png -alpha off -channel G -evaluate divide 0.42 -channel B -evaluate divide 0.08 +channel -set colorspace RGB -colorspace sRGB -type TrueColor -depth 8 -strip -quality 90 build/maps/traps-coils-emission.jpg
    fi
}
export_models() {
    session="traps-export-$$"
    baku run art/traps/game/ --session "$session" --no-qa
    write pins '"TrapPins"'
    write burner '"TrapBurnerFrame","TrapBurnerCoils"'
    write press '"TrapPressFrame","TrapPressHammer"'
    baku --session "$session" session.shutdown
}
export_trough() {
    session="traps-export-trough-$$"
    baku run art/traps/game/ --session "$session" --no-qa -- only=trough
    write trough '"TrapTroughLeft","TrapTroughRight","TrapTroughMid","TrapTroughLiquid"'
    baku --session "$session" session.shutdown
}
write() {
    baku --session "$session" asset.export --path "web/models/traps-$1.glb" --export_animations false --objects "[$2]"
    chmod 644 "web/models/traps-$1.glb"
}
check() { baku run art/traps/check/ --session "traps-check-$$" --no-qa; baku --session "traps-check-$$" session.shutdown; }
shot() {
    out="$1"
    shift
    baku run art/traps/look/ --session "traps-$out-$$" --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
    baku --session "traps-$out-$$" session.shutdown
}

trough() {
    pair "bake channel" "bake caps"
    bake brine
    export_trough
    check
    pair "shot traps-trough shot=trough" "shot traps-trough-master shot=trough game=false"
    pair "shot traps-trough-end shot=trough-end" "shot traps-trough-seam shot=trough-seam"
    shot traps-trough-widths shot=trough-widths
    pair "shot traps-trough-tank shot=trough-tank" "shot traps-trough-tank-close shot=trough-tank-close"
}

if [ $# -eq 0 ]; then
    surroundings
    model
    pair "bake pins" "bake burner"
    pair "bake coils" "bake press"
    export_models
    pair "shot traps-overview shot=overview save=true" "shot traps-pins shot=pins"
    pair "shot traps-burner shot=burner" "shot traps-press shot=press"
    pair "shot traps-tank shot=tank" "shot traps-press-strike shot=press strike=1.08 walkers=false"
    trough
else
    "$@"
fi
