#!/bin/sh
set -eu
serif=/usr/share/fonts/liberation/LiberationSerif-Bold.ttf
sans=/usr/share/fonts/TTF/DejaVuSansCondensed-Bold.ttf
maps=build/maps
work="$(mktemp -d build/stamps.XXXXXX)"
trap 'rm -rf "$work"' EXIT

set --
n=0
while [ $n -lt 8 ]; do
    magick -size 512x512 xc:black -fill white -font "$serif" -pointsize 178 -gravity center -annotate +0-2 "$((n + 1))" "$work/n$n.png"
    set -- "$@" "$work/n$n.png"
    n=$((n + 1))
done
n=8
for word in OUT IN TIME; do
    magick -size 512x512 xc:black -fill white -font "$sans" -pointsize 98 -kerning 6 -gravity center -annotate +0-2 "$word" "$work/n$n.png"
    set -- "$@" "$work/n$n.png"
    n=$((n + 1))
done
for marks in \
    "rectangle 208,247 304,265" \
    "rectangle 208,247 304,265 rectangle 247,208 265,304" \
    "rectangle 222,251 290,261" \
    "roundrectangle 220,216 244,296 5,5 roundrectangle 268,216 292,296 5,5" \
    "roundrectangle 248,166 264,250 6,6"; do
    magick -size 512x512 xc:black -fill white -draw "$marks" "$work/n$n.png"
    set -- "$@" "$work/n$n.png"
    n=$((n + 1))
done
drawers="fill white rectangle 156,174 355,337"
for y in 190 238 286; do
    for x in 172 232 292; do
        drawers="$drawers fill black rectangle $x,$y $((x + 47)),$((y + 35)) fill white rectangle $((x + 15)),$((y + 14)) $((x + 32)),$((y + 21))"
    done
done
for icon in \
    "$drawers" \
    "fill white polygon 158,172 158,340 262,256 polygon 254,172 254,340 358,256" \
    "fill none stroke white stroke-width 26 ellipse 256,266 64,62 -12,250 stroke none fill white polygon 228,164 228,250 294,207" \
    "fill white polygon 146,222 188,222 250,168 250,344 188,290 146,290 fill none stroke white stroke-width 22 ellipse 252,256 46,48 -52,52 ellipse 252,256 94,92 -52,52"; do
    magick -size 512x512 xc:black -draw "$icon" "$work/n$n.png"
    set -- "$@" "$work/n$n.png"
    n=$((n + 1))
done
magick montage "$@" -tile 8x3 -geometry 512x512+0+0 -background black "$work/rows.png"
magick "$work/rows.png" -background black -gravity north -extent 4096x2048 -fill gray80 -draw 'rectangle 2048,1536 2559,2047' -blur 0x1.2 -colorspace Gray -depth 8 -strip "$maps/console-stamps.png"

set --
for digit in 9 8 7 6 5 4 3 2 1 0; do
    magick -size 320x393 xc:'#e2d6bd' -fill '#15100c' -font "$sans" -pointsize 372 -gravity center -annotate +0+6 "$digit" "$work/d$digit.png"
    set -- "$@" "$work/d$digit.png"
done
magick "$@" -append -depth 8 -strip "$maps/console-digits.png"

strip() {
    magick -size 512x256 gradient:'#1c1814-#0b0908' -fill none -stroke '#3a3024' -strokewidth 6 -draw 'rectangle 3,3 509,253' \
        -stroke none -fill '#d9c9a3' -font "$sans" -pointsize 190 -kerning 6 -gravity center -annotate +0+4 "$2" -blur 0x0.8 -depth 8 -strip "$maps/console-$1.png"
}
strip out 00
strip in 00
strip time 0:00
