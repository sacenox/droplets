#!/bin/sh
set -eu
set --
i=0
while [ $i -le 20 ]; do
    y=$((1032 - i * 32))
    if [ $((i % 5)) -eq 0 ]; then right=478 thick=3; else right=418 thick=2; fi
    set -- "$@" -draw "rectangle 330,$((y - thick)) $right,$((y + thick))"
    i=$((i + 1))
done
magick -size 2048x1280 xc:black -fill white "$@" -blur 0x0.9 -colorspace Gray -depth 8 -strip build/maps/props-marks.png
set --
i=0
while [ $i -le 30 ]; do
    if [ $((i % 5)) -eq 0 ]; then inner=350 half=7; else inner=405 half=3; fi
    set -- "$@" -draw "translate 512,512 rotate $((i * 9 - 135)) rectangle -$half,-468 $half,-$inner"
    i=$((i + 1))
done
magick -size 1024x1024 radial-gradient:'#eadcba'-'#c4ab7c' \
    \( -size 1024x1024 -seed 7 plasma:gray60-gray90 -colorspace Gray -blur 0x3 +level 80%,100% \) -compose Multiply -composite \
    -fill none -stroke '#1c130c' -strokewidth 5 -draw 'arc 44,44 980,980 135,405' \
    -stroke none -fill '#1c130c' "$@" -depth 8 -strip build/maps/props-dial.png
