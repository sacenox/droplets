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
magick montage "$@" -tile 8x2 -geometry 512x512+0+0 -background black "$work/half.png"
magick "$work/half.png" -background black -gravity north -extent 4096x2048 -blur 0x1.2 -colorspace Gray -depth 8 -strip "$maps/console-stamps.png"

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

terrain="path 'M 60,96 L 964,96 L 964,590 L 60,590 Z
M 330,150 C 420,142 470,186 540,176 C 600,146 640,140 700,170 C 760,190 830,170 880,240 C 905,330 900,400 880,452 L 700,456 L 690,470 C 660,500 660,520 610,526 L 330,524 C 280,500 200,480 150,450 C 140,400 190,356 250,350 C 330,366 380,388 440,362 C 520,352 590,372 640,366 L 640,300 L 90,300 L 96,200 C 180,190 250,170 330,150 Z
M 716,300 L 800,300 C 820,320 812,360 780,366 L 716,368 Z'"
magick -size 1024x691 radial-gradient:'#141b1d-#07090a' \
    \( -size 1024x691 xc:none -fill '#77807a' -draw "fill-rule evenodd $terrain" -blur 0x1.5 -channel A -evaluate multiply 0.62 +channel \) -composite \
    -fill none -stroke '#d8d2b4' -strokewidth 7 \
    -draw "path 'M 250,250 L 250,190 L 330,190 M 610,190 L 690,190 L 690,250 M 690,430 L 690,490 L 610,490 M 330,490 L 250,490 L 250,430'" \
    -depth 8 -strip "$maps/console-minimap.png"
