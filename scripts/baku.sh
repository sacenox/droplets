#!/bin/sh
set -eu
BLOOD="$HOME/.blood/toolchains/v0.0.23/blood"
export BLOOD
exec ba "$@"
