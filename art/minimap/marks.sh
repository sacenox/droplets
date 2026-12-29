#!/bin/sh
set -eu
maps=build/maps
mkdir -p "$maps"

set --
i=0
while [ $i -le 48 ]; do
    x=$((1434 + i * 512 / 10))
    top=758
    if [ $((i % 8)) -eq 0 ]; then half=6 long=32; elif [ $((i % 4)) -eq 0 ]; then half=5 long=24; else half=4 long=15; fi
    set -- "$@" -draw "rectangle $((x - half)),$top $((x + half)),$((top + long))"
    i=$((i + 1))
done
magick -size 4096x1024 xc:black -fill white -draw 'rectangle 256,128 768,384' -draw 'rectangle 1000,764 1048,772' "$@" \
    -fill gray80 -draw 'rectangle 256,640 768,896' -blur 0x1.0 -colorspace Gray -depth 8 -strip "$maps/minimap-marks.png"

cave='polygon 0,0 512,0 512,30 470,24 430,33 384,26 350,36 312,30 288,40 262,31 222,24 190,34 150,28 112,38 74,27 40,33 0,24'
floor='polygon 0,128 0,60 34,57 60,64 128,62 176,60 192,66 196,84 170,90 128,92 104,99 160,103 226,101 262,97 300,99 318,90 350,88 366,78 420,76 452,70 480,58 512,54 512,128'
shelf='polygon 232,64 262,59 330,61 372,57 384,63 366,72 322,75 280,73 246,72'
magick -size 512x128 gradient:'#17130f-#0b0908' \
    -fill '#b5a78e' -draw "$cave" -draw "$floor" -draw "$shelf" -blur 0x0.7 \
    \( -size 512x128 -seed 11 plasma:gray55-gray95 -colorspace Gray -blur 0x1.5 \) -compose Multiply -composite \
    \( -size 512x128 radial-gradient:white-gray45 \) -compose Multiply -composite \
    -fill 'rgba(230,160,60,0.10)' -stroke '#f0a53a' -strokewidth 3 -draw 'rectangle 98,16 246,112' \
    -alpha off -depth 8 -strip "PNG24:$maps/minimap-screen.png"
