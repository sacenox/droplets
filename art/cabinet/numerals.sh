#!/bin/sh
set -eu
font=/usr/share/fonts/liberation/LiberationSerif-Regular.ttf
set --
for numeral in I II III IV; do set -- "$@" \( -size 1024x512 xc:black -font "$font" -pointsize 410 -kerning -6 -gravity center -annotate +0+4 "$numeral" \); done
magick -fill white "$@" +append -blur 0x1.4 -colorspace Gray -depth 8 -strip build/maps/cabinet-numerals.png
