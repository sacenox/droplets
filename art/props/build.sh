#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
self="$PWD/art/props/build.sh"
mkdir -p build/maps web/models
log="build/props-$$.log"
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
    ./art/props/marks.sh
    baku run art/props/model/ --no-qa
}
veil() {
    case "$1" in dripper | jar) rim='#6f7c75' ;; *) rim='#c9d2cb' ;; esac
    magick "build/maps/props-$1-veil.png" -alpha off -channel R -separate +channel -colorspace Gray "build/maps/props-$1-alpha.png"
    magick "build/maps/props-$1-veil.png" -alpha off -channel G -separate +channel -colorspace Gray -level 25%,75% "build/maps/props-$1-ink.png"
    magick \( "build/maps/props-$1-ink.png" -alpha off -evaluate multiply 0 -fill '#c9d2cb' -colorize 100 -set colorspace sRGB -type TrueColor \) \
        \( +clone -fill "$rim" -colorize 100 \) \( "build/maps/props-$1-alpha.png" -level 16%,45% \) -composite \
        \( +clone -fill '#7b5a30' -colorize 100 \) \( "build/maps/props-$1-ink.png" -morphology Dilate Disk:1 \) -composite -type TrueColor "build/maps/props-$1-tint.png"
    magick "build/maps/props-$1-ink.png" -evaluate multiply 0.9 "build/maps/props-$1-alpha.png" -compose Lighten -composite "build/maps/props-$1-cover.png"
    magick "build/maps/props-$1-tint.png" "build/maps/props-$1-cover.png" -alpha off -compose CopyOpacity -composite -depth 8 -strip "PNG32:build/maps/props-$1.png"
}
bake() {
    baku run art/props/game/ --no-qa -- only="$1"
    case "$1" in dripper | jar | flask | lens) veil "$1"; return ;; esac
    magick "build/maps/props-$1-albedo.png" -alpha off -set colorspace RGB -colorspace sRGB -depth 8 -strip -sampling-factor 4:4:4 -quality 90 "build/maps/props-$1-albedo.jpg"
    magick "build/maps/props-$1-normal.png" -alpha off -strip -sampling-factor 4:4:4 -quality 90 "build/maps/props-$1-normal.jpg"
    for map in roughness metallic; do
        magick "build/maps/props-$1-$map.png" -alpha off -colorspace Gray -resize 50% -depth 8 -strip "build/maps/props-$1-$map-game.png"
    done
}
export_models() {
    session="props-$$"
    baku run art/props/game/ --session "$session" --no-qa
    ./scripts/baku.sh --session "$session" scene.inspect --type_filter MESH > build/props-pivots.json
    baku run art/props/game/ --session "$session" --no-qa -- only=local
    write manifold '"SpawnerManifold","SpawnerTube"'
    write spawner '"SpawnerClamp","SpawnerStem","SpawnerBody","SpawnerGlass","SpawnerBlood","SpawnerMeniscus","SpawnerDrop","SpawnerBubble"'
    write vial '"ExitVialGlass","ExitVialCollar","ExitVialFill","ExitVialMeniscus","ExitVialRipple","ExitVialBubble"'
    write source '"SourceVialStand","SourceVialGlass","SourceVialBlood","SourceVialMeniscus","SourceVialBubble","SourceVialRipple","SourceVialNeedle"'
    write loupe '"LoupeMount","LoupeArmOuter","LoupeArmInner","LoupeArmStage1","LoupeArmStage2","LoupeArmStage3","LoupeArmStage4","LoupeArmStage5","LoupeRing","LoupeLens"'
    write brick '"BuilderBrick"'
    baku --session "$session" session.shutdown
}
write() {
    baku --session "$session" asset.export --path "web/models/props-$1.glb" --objects "[$2]"
    ./scripts/tool.sh pivots "web/models/props-$1.glb" build/props-pivots.json
    chmod 644 "web/models/props-$1.glb"
}
shot() {
    out="$1"
    shift
    baku run art/props/look/ --no-qa -- spp="${SPP:-256}" out="build/$out.png" "$@"
}

case "${1:-all}" in
    all)
        surroundings
        model
        pair "bake manifold" "bake spawner"
        pair "bake vial" "bake brick"
        pair "bake dripper" "bake jar"
        pair "bake source" "bake flask"
        pair "bake loupe" "bake lens"
        export_models
        pair "shot props-hero shot=hero x=-1.6 z=-0.9 save=true" "shot props-game-hero shot=hero game=true x=-1.6 z=-0.9"
        pair "shot props-spawner-close shot=spawner-close" "shot props-vial-brick-close shot=vial-brick-close"
        pair "shot props-source-close shot=source-close" "shot props-game-source-close shot=source-close game=true"
        pair "shot props-source-macro shot=source-macro" "shot props-game-source-macro shot=source-macro game=true"
        pair "shot props-spawner-macro shot=spawner-macro" "shot props-game-spawner-macro shot=spawner-macro game=true"
        pair "shot props-inlet shot=inlet" "shot props-game-inlet shot=inlet game=true"
        pair "shot props-outlet shot=outlet" "shot props-game-outlet shot=outlet game=true"
        pair "shot props-stem shot=stem" "shot props-game-stem shot=stem game=true"
        pair "shot props-vial-macro shot=vial-macro" "shot props-game-vial-macro shot=vial-macro game=true"
        pair "shot props-vial-empty shot=vial-macro game=true fill=0.06" "shot props-vial-full shot=vial-macro game=true fill=1.0"
        pair "shot props-hose shot=hose" "shot props-game-hose shot=hose game=true"
        pair "shot props-loupe-close shot=loupe-close" "shot props-game-loupe-close shot=loupe-close game=true"
        pair "shot props-loupe-reach shot=loupe-reach x=8.2 z=2.8" "shot props-game-loupe-reach shot=loupe-reach game=true x=8.2 z=2.8"
        pair "shot props-loupe-stages shot=loupe-stages x=8.2 z=2.8" "shot props-game-loupe-stages shot=loupe-stages game=true x=8.2 z=2.8"
        pair "shot props-game-spawner-close shot=spawner-close game=true" "shot props-game-vial-brick-close shot=vial-brick-close game=true"
        ;;
    pair) shift; pair "$@" ;;
    *) "$@" ;;
esac
