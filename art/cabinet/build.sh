#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/cabinet/build.sh"
mkdir -p build/maps web/models
log="build/cabinet-$$.log"
trap 'rm -f "$log"' EXIT
baku() { ./scripts/baku.sh "$@" > "$log" 2>&1 || { cat "$log"; exit 1; }; }
together() {
    jobs=""
    for task in "$@"; do "$self" $task & jobs="$jobs $!"; done
    for job in $jobs; do wait "$job"; done
}

cave() {
    blender --factory-startup -b --python-exit-code 1 -P art/cabinet/plaster.py -- "$1" "$PWD/build/cabinet-plaster-$1.blend" "${VOXEL:-0.02}" > "$log" 2>&1 || { cat "$log"; exit 1; }
    grep '^cave' "$log"
}
plaster() { seq 12 | xargs -P 6 -n 1 "$self" cave; }
surroundings() {
    [ -f build/clay.blend ] || ./art/environment/build.sh clay
    [ -f build/environment-parts.blend ] || ./art/environment/build.sh model
    [ -f build/lamp-parts.blend ] || ./art/lamp/build.sh model
    [ -f build/console-parts.blend ] || { ./art/console/build.sh stamps && ./art/console/build.sh model; }
    [ -f build/props-parts.blend ] || ./art/props/build.sh model
}
model() {
    ./art/cabinet/numerals.sh
    baku run art/cabinet/model/ --no-qa
}
assemble() { baku run art/cabinet/model/ --no-qa -- stage="$1"; }
colour() { magick "build/maps/cabinet-$1.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 "build/maps/cabinet-$1.jpg"; }
bake() {
    baku run art/cabinet/game/ --no-qa -- only="$1"
    case "$1" in
        glass)
            magick -size 1024x1024 xc:'#c9d2cb' \( build/maps/cabinet-glass-veil.png -alpha off -colorspace Gray -depth 8 \) \
                -alpha off -compose CopyOpacity -composite -depth 8 -strip PNG32:build/maps/cabinet-glass.png
            return ;;
        plaster | shade) return ;;
        glow) colour glow-emission ;;
    esac
    colour "$1-albedo"
    magick "build/maps/cabinet-$1-normal.png" -alpha off -fill '#8080ff' -opaque black -strip -sampling-factor 4:4:4 -quality 88 "build/maps/cabinet-$1-normal.jpg"
    for map in roughness metallic; do
        magick "build/maps/cabinet-$1-$map.png" -alpha off -colorspace Gray -resize 50% +dither -posterize 64 -depth 8 -strip "build/maps/cabinet-$1-$map-game.png"
    done
}
plaster_maps() {
    together "bake plaster" "bake shade"
    magick build/maps/cabinet-plaster-albedo.png -alpha off -set colorspace RGB -fuzz 25% -fill '#b3a896' -opaque black -fuzz 0 \
        \( build/maps/cabinet-plaster-shade.png -alpha off -set colorspace RGB -fuzz 2% -fill white -opaque black -fuzz 0 -evaluate multiply 0.55 -evaluate add 45% \) \
        -compose Multiply -composite -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 build/maps/cabinet-plaster-albedo.jpg
    magick \( build/maps/cabinet-plaster-normal.png -alpha off \) \( +clone -fill '#8080ff' -colorize 100 \) \
        \( -clone 0 -channel B -separate +channel -threshold 38% -negate -morphology Dilate Disk:1 \) -composite -strip -sampling-factor 4:4:4 -quality 86 build/maps/cabinet-plaster-normal.jpg
}
quoted() { printf '"%s",' "$@" | sed 's/,$//'; }
export_models() {
    session="cabinet-$$"
    baku run art/cabinet/game/ --session "$session" --no-qa
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH --limit 200 --detail true > build/cabinet-pivots.json
    baku run art/cabinet/game/ --session "$session" --no-qa -- only=local
    baku --session "$session" asset.export --path web/models/cabinet.glb --objects "[$(quoted CabinetCarcase CabinetPlaques CabinetRail CabinetSconce CabinetSconceBulb CabinetLadder)]"
    baku --session "$session" asset.export --path web/models/cabinet-drawer.glb --objects "[$(quoted DrawerBody DrawerGlass DrawerVialFill DrawerBulb $(seq -f 'DrawerPlaster%g' 12))]"
    baku --session "$session" session.shutdown
    python3 -I art/cabinet/pivots.py web/models/cabinet.glb build/cabinet-pivots.json
    python3 -I art/cabinet/pivots.py web/models/cabinet-drawer.glb
    chmod 644 web/models/cabinet.glb web/models/cabinet-drawer.glb
}
layout() {
    session="cabinet-layout-$$"
    baku run art/cabinet/model/ --session "$session" --no-qa -- stage=rest
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH --limit 1000 --detail true > build/cabinet-rest.json
    baku --session "$session" session.shutdown
    python3 -I art/cabinet/layout.py build/cabinet-rest.json web/models/cabinet-drawer.glb art/cabinet/layout.json
    cp art/cabinet/layout.json web/models/cabinet-layout.json
}
shot() {
    out="$1"
    shift
    baku run art/cabinet/look/ --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
}

case "${1:-all}" in
    all)
        together plaster surroundings
        model
        together "bake carcase" "bake fittings" "bake drawer"
        together "bake glow" "bake glass" plaster_maps
        export_models
        together layout "assemble master" "assemble game"
        together "shot cabinet-front shot=front save=true" "shot cabinet-game-front shot=front game=true"
        together "shot cabinet-hero shot=hero" "shot cabinet-game-hero shot=hero game=true"
        together "shot cabinet-drawer-close shot=close" "shot cabinet-game-drawer-close shot=close game=true"
        ;;
    *) "$@" ;;
esac
