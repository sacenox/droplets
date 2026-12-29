#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/manual/build.sh"
mkdir -p build/maps web/models
log="build/manual-$$.log"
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
    [ -f build/lamp-parts.blend ] || ./art/lamp/build.sh model
}
model() { baku run art/manual/model/ --no-qa; }
bake() {
    baku run art/manual/game/ --no-qa -- only=maps
    magick build/maps/manual-albedo.png -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 build/maps/manual-albedo.jpg
    magick build/maps/manual-normal.png -alpha off -strip -sampling-factor 4:4:4 -quality 90 build/maps/manual-normal.jpg
    for map in roughness metallic; do
        magick "build/maps/manual-$map.png" -alpha off -colorspace Gray -resize 50% -depth 8 -strip "build/maps/manual-$map-game.png"
    done
}
export_models() {
    session="manual-$$"
    baku run art/manual/game/ --session "$session" --no-qa
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH > build/manual-pivots.json
    baku run art/manual/game/ --session "$session" --no-qa -- only=local
    baku --session "$session" asset.export --path web/models/manual.glb --objects '["ManualBody","ManualPageLeft","ManualPageRight","ManualFlipLeafFront","ManualFlipLeafBack","ManualKeyPrev","ManualKeyClose","ManualKeyNext"]'
    baku --session "$session" session.shutdown
    ./scripts/tool.sh pivots web/models/manual.glb build/manual-pivots.json
    LC_ALL=C sed -i 's/"doubleSided":true,\("name":"ManualFlip\)/                   \1/g' web/models/manual.glb
    chmod 644 web/models/manual.glb
}
shot() {
    out="$1"
    shift
    baku run art/manual/look/ --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
}

case "${1:-all}" in
    all)
        surroundings
        model
        bake
        export_models
        pair "shot manual-hero shot=hero save=true" "shot manual-game-hero shot=hero game=true"
        pair "shot manual-close shot=close" "shot manual-game-close shot=close game=true"
        pair "shot manual-side shot=side exposure=1.4 game=true" "shot manual-back shot=back exposure=1.4 game=true"
        pair "shot manual-keys shot=keys game=true" "shot manual-clip shot=clip game=true"
        pair "shot manual-flip shot=flip turn=65 game=true" "shot manual-landed shot=flip turn=180 game=true"
        ;;
    pair) shift; pair "$@" ;;
    *) "$@" ;;
esac
