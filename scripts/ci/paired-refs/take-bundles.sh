#!/usr/bin/env bash
# Usage: take-bundles.sh <dest> <tree>...
# Moves each named tree's downloaded bundle artifact, the directory
# $RUNNER_TEMP/artifacts/$PREFIX<tree>, to <dest>/<tree>. A tree's bundles are
# taken from the artifact the workflow names for it, never from what an
# artifact holds. A tree with no artifact packed nothing.
set -euo pipefail
dest=$1
shift
mkdir -p "$dest"
for tree in "$@"; do
	if [[ -d $RUNNER_TEMP/artifacts/$PREFIX$tree ]]; then mv "$RUNNER_TEMP/artifacts/$PREFIX$tree" "$dest/$tree"; fi
done
