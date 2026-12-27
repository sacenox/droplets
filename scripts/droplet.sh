#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build web/models
build() {
  blender --factory-startup -b --python-exit-code 1 -P art/droplet/build.py -- "$1" "$PWD/$2"
}
build film build/droplet-film.blend
build game web/models/droplet.glb
for shot in hero strip crowd climb_hero climb_strip float_hero float_strip bomb_hero bomb_strip block_hero block_strip build_hero build_strip bash_hero bash_strip mine_hero mine_strip dig_hero dig_strip; do
  case $shot in
    hero) size=720x720 out=hero ;;
    strip) size=1600x320 out=strip ;;
    crowd) size=1280x720 out=crowd ;;
    climb_hero) size=720x720 out=climb-hero ;;
    climb_strip) size=1600x480 out=climb-strip ;;
    float_hero) size=720x720 out=float-hero ;;
    float_strip) size=1600x480 out=float-strip ;;
    bomb_hero) size=720x720 out=bomb-hero ;;
    bomb_strip) size=1600x480 out=bomb-strip ;;
    block_hero) size=720x720 out=block-hero ;;
    block_strip) size=1600x480 out=block-strip ;;
    build_hero) size=720x720 out=build-hero ;;
    build_strip) size=1600x480 out=build-strip ;;
    bash_hero) size=720x720 out=bash-hero ;;
    bash_strip) size=1600x480 out=bash-strip ;;
    mine_hero) size=720x720 out=mine-hero ;;
    mine_strip) size=1600x480 out=mine-strip ;;
    dig_hero) size=720x720 out=dig-hero ;;
    dig_strip) size=1600x480 out=dig-strip ;;
  esac
  scripts/baku.sh run ./art/droplet/look/ --render "build/$out.png" --size "$size" --spp 64 --device GPU --no-qa -- "shot=$shot"
done
