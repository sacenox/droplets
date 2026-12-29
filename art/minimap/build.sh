#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/minimap/build.sh"
mkdir -p build/maps web/models
log="build/minimap-$$.log"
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
model() {
    ./art/minimap/marks.sh
    baku run art/minimap/model/ --no-qa
}
bake() {
    baku run art/minimap/game/ --no-qa -- only=maps
    magick build/maps/minimap-albedo.png -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 build/maps/minimap-albedo.jpg
    magick build/maps/minimap-normal.png -alpha off -strip -sampling-factor 4:4:4 -quality 90 build/maps/minimap-normal.jpg
    for map in roughness metallic; do
        magick "build/maps/minimap-$map.png" -alpha off -colorspace Gray -resize 50% -depth 8 -strip "build/maps/minimap-$map-game.png"
    done
}
export_models() {
    session="minimap-$$"
    baku run art/minimap/game/ --session "$session" --no-qa
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH > build/minimap-pivots.json
    baku run art/minimap/game/ --session "$session" --no-qa -- only=local
    baku --session "$session" asset.export --path web/models/minimap.glb --objects '["MinimapBody","MinimapScreen","MinimapScrollLeft","MinimapScrollRight"]'
    baku --session "$session" session.shutdown
    ./scripts/tool.sh pivots web/models/minimap.glb build/minimap-pivots.json
    chmod 644 web/models/minimap.glb
}
shot() {
    out="$1"
    shift
    baku run art/minimap/look/ --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
}

case "${1:-all}" in
    all)
        surroundings
        model
        bake
        export_models
        pair "shot minimap-hero shot=hero save=true" "shot minimap-game-hero shot=hero game=true"
        pair "shot minimap-close shot=close" "shot minimap-game-close shot=close game=true"
        pair "shot minimap-side shot=side exposure=1.4" "shot minimap-game-side shot=side exposure=1.4 game=true"
        pair "shot minimap-key shot=key" "shot minimap-game-key shot=key game=true"
        pair "shot minimap-back shot=back" "shot minimap-game-back shot=back game=true"
        ;;
    pair) shift; pair "$@" ;;
    *) "$@" ;;
esac
