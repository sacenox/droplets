#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build/maps web/models
log="build/environment-$$.log"
trap 'rm -f "$log"' EXIT
baku() { ./scripts/baku.sh "$@" > "$log" 2>&1 || { cat "$log"; exit 1; }; }

clay() { blender --factory-startup -b --python-exit-code 1 -P art/environment/clay.py -- "$PWD/build/clay.blend" "${VOXEL:-0.036}"; }
model() { baku run art/environment/model/ --no-qa; }
bake() {
    baku run art/environment/game/ --no-qa -- only="$1"
    magick "build/maps/$1-albedo.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 92 "build/maps/$1-albedo.jpg"
    magick "build/maps/$1-normal.png" -alpha off -strip -sampling-factor 4:4:4 -quality 92 "build/maps/$1-normal.jpg"
    magick "build/maps/$1-roughness.png" -alpha off -colorspace Gray -resize 50% -depth 8 -strip "build/maps/$1-roughness-half.png"
    magick "build/maps/$1-roughness-half.png" -evaluate set 0 "build/maps/$1-metallic.png"
}
export_models() {
    session="environment-$$"
    baku run art/environment/game/ --session "$session" --no-qa
    tank='"TankPlinth","TankBrass","TankGlass","TankGlassFront","TankLid"'
    baku --session "$session" asset.export --path web/models/environment-table.glb --objects '["Table"]'
    baku --session "$session" asset.export --path web/models/environment-tank.glb --objects "[$tank]"
    baku --session "$session" asset.export --path web/models/environment-clay.glb --objects '["Clay"]'
    baku --session "$session" asset.export --path web/models/environment.glb --objects "[\"Table\",$tank,\"Clay\"]"
    baku --session "$session" session.shutdown
    chmod 644 web/models/environment*.glb
}
look() {
    save=true
    for shot in hero angle clay-close; do
        baku run art/environment/look/ --no-qa -- shot="$shot" spp="${SPP:-256}" save="$save" out="build/env-$shot.png"
        save=false
    done
}
look_game() {
    for shot in hero angle clay-close; do
        baku run art/environment/look/ --no-qa -- shot="$shot" spp="${SPP:-256}" from=web/models/environment.glb master=false out="build/env-game-$shot.png"
    done
}

if [ $# -eq 0 ]; then
    clay
    model
    for asset in table plinth brass clay; do bake "$asset"; done
    export_models
    look
    look_game
else
    "$@"
fi
