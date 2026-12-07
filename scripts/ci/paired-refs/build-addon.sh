#!/usr/bin/env bash
# Usage: build-addon.sh <tree> <grammar> <out-dir> <trees-dir>
# Puts <grammar>'s addon in the prepared tree <trees-dir>/<tree>, with the
# profile <out-dir>/refs.json names. With BUILD_STORE=true, an addon stored
# under the tree's native build fingerprint is restored instead of built
# (build-store.mts), unless BUILD_STORE_WHOLE=true: a run of the library kind
# loads every grammar's addon into one process, which maps one engine, so the
# tree's job builds every addon itself and they carry one engine stamp. Otherwise the tree's own build-native script builds it,
# choosing the crate features, into a cargo target of its own that is removed
# once the addon is built; with BUILD_STORE_OUTBOX naming a directory as well,
# the built addon is packed under the tree's name there for a job that holds the store's write token
# to upload, and a failed pack is a warning. With BUILD_STORE_ONLY=true
# it builds nothing: an addon that is not stored fails. Where GNU time is
# installed, the build's peak memory and wall time end the log.
set -euo pipefail
name=$1
grammar=$2
out=$3
trees=$4
profile=$(jq -r .profile "$out/refs.json")
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cd "$trees/$name"
store=(env "BUILD_STORE_TREE=$name" pnpm exec tsx "$here/build-store.mts")
if [[ ${BUILD_STORE:-} == true && ${BUILD_STORE_WHOLE:-} != true ]] && "${store[@]}" fetch "$grammar" "$profile" "$out/store/$name"; then exit 0; fi
if [[ ${BUILD_STORE_ONLY:-} == true ]]; then
	echo "::error::$name $grammar: no addon is stored for it, and a restore-only run builds nothing"
	exit 1
fi
if [[ $profile == release ]]; then flags=(--release); else flags=(--profile "$profile"); fi
export CARGO_TARGET_DIR="$trees/target-$name-$grammar"
peak="$out/peak-$name-$grammar.txt"
measure=()
if /usr/bin/time -f '' true 2>/dev/null; then measure=(/usr/bin/time -o "$peak" -f 'peak memory %M KB, %e s'); fi
"${measure[@]}" pnpm exec tsx scripts/build-native.mts "$grammar" "${flags[@]}"
rm -rf "$CARGO_TARGET_DIR"
if [[ ${BUILD_STORE:-} == true && -n ${BUILD_STORE_OUTBOX:-} ]]; then
	"${store[@]}" pack "$grammar" "$profile" || echo "::warning::$name $grammar: packing the built addon failed"
fi
echo "$grammar: built${measure:+ ($(<"$peak"))}"
