#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/lamp/build.sh"
mkdir -p build/maps web/models
log="build/lamp-$$.log"
trap 'rm -f "$log"' EXIT
baku() { ./scripts/baku.sh "$@" > "$log" 2>&1 || { cat "$log"; exit 1; }; }

model() { baku run art/lamp/model/ --no-qa; }
colour() { magick "build/maps/lamp-$1.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 88 "build/maps/lamp-$1.jpg"; }
bake() {
    baku run art/lamp/game/ --no-qa -- only="$1"
    if [ "$1" = bulb ]; then colour bulb-emission; return; fi
    colour "$1-albedo"
    magick "build/maps/lamp-$1-normal.png" -alpha off -strip -sampling-factor 4:4:4 -quality 88 "build/maps/lamp-$1-normal.jpg"
    for map in roughness metallic; do
        magick "build/maps/lamp-$1-$map.png" -alpha off -colorspace Gray -resize 50% -depth 8 -strip "build/maps/lamp-$1-$map-half.png"
    done
}
export_models() {
    session="lamp-$$"
    baku run art/lamp/game/ --session "$session" --no-qa
    baku --session "$session" asset.export --path web/models/lamp.glb --objects '["LampBase","LampArm","LampShade","LampBulb"]'
    baku --session "$session" session.shutdown
    chmod 644 web/models/lamp.glb
}
look() {
    save=true
    for shot in hero three-quarter shade-close; do
        baku run art/lamp/look/ --no-qa -- shot="$shot" spp="${SPP:-256}" save="$save" out="build/lamp-$shot.png"
        save=false
    done
}
look_game() {
    for shot in hero three-quarter shade-close; do
        baku run art/lamp/look/ --no-qa -- shot="$shot" spp="${SPP:-256}" from=web/models/lamp.glb out="build/lamp-game-$shot.png"
    done
}

if [ $# -eq 0 ]; then
    model
    jobs=""
    for asset in base arm shade bulb; do "$self" bake "$asset" & jobs="$jobs $!"; done
    for job in $jobs; do wait "$job"; done
    export_models
    "$self" look & master=$!
    "$self" look_game & game=$!
    wait "$master"
    wait "$game"
else
    "$@"
fi
