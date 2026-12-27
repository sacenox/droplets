#!/bin/sh
set -eu
set --
i=0
while [ $i -le 20 ]; do
    y=$((1032 - i * 32))
    if [ $((i % 5)) -eq 0 ]; then right=478 thick=5; else right=418 thick=3; fi
    set -- "$@" -draw "rectangle 330,$((y - thick)) $right,$((y + thick))"
    i=$((i + 1))
done
magick -size 2048x1280 xc:black -fill white "$@" -blur 0x0.9 -colorspace Gray -depth 8 -strip build/maps/props-marks.png
