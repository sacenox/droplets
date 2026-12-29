#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build/intro/shot1 build/intro/shot2 build/intro/shot3 build/intro/shot4

minimap_title() {
    magick -size 512x128 xc:'#0c0b09' \
        -fill '#e2d8c3' -draw "rectangle 76,98 436,108" \
        -fill '#e2d8c3' -font DejaVu-Sans-Bold -pointsize 56 -gravity center -annotate +0-4 "DROPLETS" \
        -fill '#c91a22' -draw "circle 126,36 126,31" -draw "circle 204,40 204,35" -draw "circle 384,36 384,31" \
        -draw "circle 154,94 154,90" -draw "circle 258,94 258,90" -draw "circle 342,94 342,90" \
        build/intro/minimap-title.png
}

render_shot() {
    shot="$1"
    end_f="$2"
    spp="${SPP:-32}"
    ./scripts/baku.sh run ./art/intro/shots/ --no-qa -- shot="$shot" mode=exr start=0 end="$end_f" spp="$spp" out_dir="build/intro/shot$shot"
}

finish_film() {
    ./art/intro/bloodshot.sh verify
    ./art/intro/bloodshot.sh render "$PWD/web/intro.mp4" --crf "${CRF:-21}"
    qa_dir="build/intro/qa-frames"
    rm -rf "$qa_dir"
    mkdir -p "$qa_dir"
    trap 'rm -rf "$qa_dir"' EXIT
    ffmpeg -y -v error -i "$PWD/web/intro.mp4" -vf "fps=24" "$qa_dir/f%04d.png"
    (cd ../bloodshot && ./scripts/bloodshot qa --frames "$OLDPWD/$qa_dir" --fps 24 --hold 23.5..25.5 --audio "$OLDPWD/build/intro/intro.wav")
    rm -rf "$qa_dir"
    trap - EXIT
}

case "${1:-all}" in
    all)
        minimap_title
        render_shot 1 143
        render_shot 2 143
        render_shot 3 143
        render_shot 4 191
        finish_film
        ;;
    minimap) minimap_title ;;
    shot1) render_shot 1 143 ;;
    shot2) render_shot 2 143 ;;
    shot3) render_shot 3 143 ;;
    shot4) minimap_title; render_shot 4 191 ;;
    film) finish_film ;;
    *) echo "usage: $0 [all|minimap|shot1|shot2|shot3|shot4|film]" >&2; exit 2 ;;
esac
