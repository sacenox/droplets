#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build web/models
build() {
  blender --factory-startup -b --python-exit-code 1 -P art/droplet/build.py -- "$1" "$PWD/$2"
}
build film build/droplet-film.blend
build game web/models/droplet.glb
for shot in hero strip crowd; do
  case $shot in hero) size=720x720 ;; strip) size=1600x320 ;; crowd) size=1280x720 ;; esac
  scripts/baku.sh run ./art/droplet/look/ --render "build/$shot.png" --size "$size" --spp 64 --device GPU --no-qa -- "shot=$shot"
done
