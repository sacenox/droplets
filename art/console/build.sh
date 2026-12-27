#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/console/build.sh"
mkdir -p build/maps web/models
log="build/console-$$.log"
trap 'rm -f "$log"' EXIT
baku() { ./scripts/baku.sh "$@" > "$log" 2>&1 || { cat "$log"; exit 1; }; }
pair() {
    "$self" $1 & first=$!
    "$self" $2 & second=$!
    wait "$first"
    wait "$second"
}

stamps() { ./art/console/stamps.sh; }
model() { baku run art/console/model/ --no-qa; }
colour() { magick "build/maps/console-$1.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 "build/maps/console-$1.jpg"; }
bake() {
    baku run art/console/game/ --no-qa -- only="$1"
    if [ "$1" = glass ]; then
        magick -size 512x798 xc:'#c9d2cb' \( build/maps/console-glass-veil.png -alpha off -colorspace Gray -depth 8 \) \
            -alpha off -compose CopyOpacity -composite -depth 8 -strip PNG32:build/maps/console-glass.png
        return
    fi
    colour "$1-albedo"
    colour "$1-emission"
    magick "build/maps/console-$1-normal.png" -alpha off -strip -sampling-factor 4:4:4 -quality 90 "build/maps/console-$1-normal.jpg"
    scale=50%
    if [ "$1" = parts ] || [ "$1" = bulb ]; then scale=100%; fi
    for map in roughness metallic; do
        magick "build/maps/console-$1-$map.png" -alpha off -colorspace Gray -resize "$scale" -depth 8 -strip "build/maps/console-$1-$map-game.png"
    done
}
export_models() {
    session="console-$$"
    names='"ConsoleChassis","KnobRateDown","KnobRateUp","CounterMinTens","CounterMinOnes","CounterRateTens","CounterRateOnes"'
    names="$names,\"ButtonPause\",\"ButtonNuke\",\"ButtonCabinet\",\"ButtonFastForward\",\"ButtonRestart\",\"ButtonAudio\",\"ReadoutOut\",\"ReadoutIn\",\"ReadoutTime\""
    for i in 1 2 3 4 5 6 7 8; do names="$names,\"Ampoule$i\",\"AmpouleInsert$i\",\"SlotBulb$i\""; done
    baku run art/console/game/ --session "$session" --no-qa
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH > build/console-pivots.json
    baku run art/console/game/ --session "$session" --no-qa -- only=local
    baku --session "$session" asset.export --path web/models/console.glb --objects "[$names]"
    baku --session "$session" session.shutdown
    python3 -I art/console/pivots.py web/models/console.glb build/console-pivots.json
    chmod 644 web/models/console.glb
}
shot() {
    out="$1"
    shift
    baku run art/console/look/ --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
}
wings() { magick build/console-left.png \( -size 16x900 xc:black \) build/console-right.png +append build/console-wings.png; }
game_glb="from=web/models/console.glb game=true"

case "${1:-all}" in
    all)
        stamps
        model
        "$self" pair "bake chassis" "bake parts" & wide=$!
        "$self" bake inserts
        "$self" pair "bake bulb" "bake glass"
        wait "$wide"
        export_models
        pair "shot console-hero shot=hero save=true" "shot console-closeup shot=closeup lift=true"
        pair "shot console-game-hero shot=hero $game_glb" "shot console-game-lift shot=closeup lift=true $game_glb"
        pair "shot console-left shot=left" "shot console-right shot=right"
        wings
        pair "shot console-game-closeup shot=closeup $game_glb" "shot console-game-right shot=right $game_glb"
        ;;
    *) "$@" ;;
esac
