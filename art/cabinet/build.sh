#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/cabinet/build.sh"
mkdir -p build/maps web/models
log="build/cabinet-$$.log"
trap 'rm -f "$log"' EXIT
baku() { ./scripts/baku.sh "$@" > "$log" 2>&1 || { cat "$log"; exit 1; }; }

cave() {
    blender --factory-startup -b --python-exit-code 1 -P art/cabinet/plaster.py -- "$1" "$PWD/build/cabinet-plaster-$1.blend" "${VOXEL:-0.016}" > "$log" 2>&1 || { cat "$log"; exit 1; }
    grep '^cave' "$log"
}
plaster() { seq 12 | xargs -P 6 -n 1 "$self" cave; }
model() { baku run art/cabinet/model/ --no-qa; }
surroundings() {
    [ -f build/clay.blend ] || ./art/environment/build.sh clay
    [ -f build/environment-parts.blend ] || ./art/environment/build.sh model
    [ -f build/lamp-parts.blend ] || ./art/lamp/build.sh model
    [ -f build/console-parts.blend ] || { ./art/console/build.sh stamps && ./art/console/build.sh model; }
    [ -f build/props-parts.blend ] || ./art/props/build.sh model
}
colour() { magick "build/maps/cabinet-$1.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 84 "build/maps/cabinet-$1.jpg"; }
bake() {
    baku run art/cabinet/game/ --no-qa -- only="$1"
    case "$1" in
        glass)
            magick -size 1088x1024 xc:'#c9d2cb' \( build/maps/cabinet-glass-veil.png -alpha off -colorspace Gray -depth 8 \) \
                -alpha off -compose CopyOpacity -composite -depth 8 -strip PNG32:build/maps/cabinet-glass.png
            return ;;
        plaster | shade) return ;;
        glow) colour glow-emission ;;
    esac
    colour "$1-albedo"
    magick "build/maps/cabinet-$1-normal.png" -alpha off -fill '#8080ff' -opaque black -resize 80% -strip -sampling-factor 4:4:4 -quality 82 "build/maps/cabinet-$1-normal.jpg"
    for map in roughness metallic; do
        magick "build/maps/cabinet-$1-$map.png" -alpha off -colorspace Gray -resize 30% +dither -posterize 40 -depth 8 -strip "build/maps/cabinet-$1-$map-game.png"
    done
}
plaster_maps() {
    together "bake plaster" "bake shade"
    magick build/maps/cabinet-plaster-albedo.png -alpha off -set colorspace RGB -fuzz 25% -fill '#b3a896' -opaque black -fuzz 0 \
        \( build/maps/cabinet-plaster-shade.png -alpha off -set colorspace RGB -evaluate multiply 0.5 -evaluate add 50% \) \
        -compose Multiply -composite -resize 83.3333% -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 84 build/maps/cabinet-plaster-albedo.jpg
    magick \( build/maps/cabinet-plaster-normal.png -alpha off \) \( +clone -fill '#8080ff' -colorize 100 \) \
        \( -clone 0 -channel B -separate +channel -threshold 58% -negate -morphology Dilate Disk:2 \) -composite -resize 66.6667% -strip -sampling-factor 4:4:4 -quality 76 build/maps/cabinet-plaster-normal.jpg
}
export_models() {
    session="cabinet-$$"
    names='"CabinetBase","CabinetSection","CabinetCornice","CabinetSconce","CabinetSconceBulb"'
    for i in $(seq 12); do names="$names,\"DrawerBody$i\",\"DrawerGlass$i\",\"DrawerVialFill$i\",\"DrawerBulb$i\",\"DrawerPlaster$i\""; done
    baku run art/cabinet/game/ --session "$session" --no-qa
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH --limit 200 > build/cabinet-pivots.json
    baku run art/cabinet/game/ --session "$session" --no-qa -- only=local
    baku --session "$session" asset.export --path web/models/cabinet.glb --objects "[$names]"
    baku --session "$session" session.shutdown
    python3 -I art/cabinet/pivots.py web/models/cabinet.glb build/cabinet-pivots.json
    chmod 644 web/models/cabinet.glb
}
shot() {
    out="$1"
    shift
    baku run art/cabinet/look/ --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
}
together() {
    jobs=""
    for task in "$@"; do "$self" $task & jobs="$jobs $!"; done
    for job in $jobs; do wait "$job"; done
}

case "${1:-all}" in
    all)
        together plaster surroundings
        model
        together "bake frame" "bake drawer" "bake glow" "bake glass"
        plaster_maps
        export_models
        together "shot cabinet-front shot=front save=true" "shot cabinet-game-front shot=front game=true"
        together "shot cabinet-hero shot=hero" "shot cabinet-game-hero shot=hero game=true"
        together "shot cabinet-drawer-close shot=close" "shot cabinet-game-drawer-close shot=close game=true"
        ;;
    *) "$@" ;;
esac
