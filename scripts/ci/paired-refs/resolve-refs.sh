#!/usr/bin/env bash
# Usage: FEATURE_REF=<ref> MASTER_REF=<ref> PROFILE=<profile> ARENA=<true|false> CANDIDATES='<name>=<ref> ...' [BUILD_PATH=<ref>] resolve-refs.sh <out-dir>
# Writes <out-dir>/refs.json: the feature and master commits, their merge base,
# whether the merge base's code equals master's (baseCodeEqualsMaster: no
# change between them outside docs/ and .claude/), the cargo profile, whether
# the arena versions run, each candidate's
# commit and ref by name, and the build path every tree's addons are built on
# (build-path.mjs resolve: BUILD_PATH's change to the build driver, or null for
# each tree's own). A candidate is one more tree measured beside feature
# against the same merge base; its name is lowercase and is none of base,
# master or feature, nor ends in -arena, which names a tree read in arena
# storage, nor is another tree's name, base's, master's and feature's
# included, followed by a hyphen, since the build store scopes a tree's
# bundles by its name.
set -euo pipefail
out=$1
mkdir -p "$out"
resolve() { git rev-parse --verify --quiet "origin/$1^{commit}" || git rev-parse --verify "$1^{commit}"; }
feature=$(resolve "$FEATURE_REF")
master=$(resolve "$MASTER_REF")
base=$(git merge-base "$feature" "$master")
baseCodeEqualsMaster=false
if git diff --quiet "$base" "$master" -- . ':(exclude)docs/' ':(exclude).claude/'; then baseCodeEqualsMaster=true; fi
candidates='{}'
for spec in ${CANDIDATES:-}; do
	name=${spec%%=*}
	ref=${spec#*=}
	if [[ $spec != *=* || ! $name =~ ^[a-z][a-z0-9-]*$ || $name == *-arena || $name =~ ^(base|master|feature)$ ]]; then
		echo "candidate '$spec': give name=ref, the name lowercase, not base, master or feature, and not ending in -arena" >&2
		exit 1
	fi
	candidates=$(jq --arg name "$name" --arg commit "$(resolve "$ref")" --arg ref "$ref" '. + {($name): {commit: $commit, ref: $ref}}' <<<"$candidates")
done
trees="base master feature $(jq -r 'keys_unsorted[]' <<<"$candidates")"
for name in $trees; do
	for other in $trees; do
		if [[ $other == "$name"-* ]]; then
			echo "candidate $other: its name continues $name's, and the build store scopes a tree's bundles by its name, so $name's scope would hold $other's labels" >&2
			exit 1
		fi
	done
done
jq -n --arg base "$base" --arg master "$master" --arg feature "$feature" --argjson baseCodeEqualsMaster "$baseCodeEqualsMaster" \
	--arg featureRef "$FEATURE_REF" --arg masterRef "$MASTER_REF" --arg profile "$PROFILE" --argjson arena "$ARENA" --argjson candidates "$candidates" \
	'{base: $base, master: $master, feature: $feature, baseCodeEqualsMaster: $baseCodeEqualsMaster, featureRef: $featureRef, masterRef: $masterRef, profile: $profile, arena: $arena, candidates: $candidates}' \
	> "$out/refs.json"
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
if [[ -n ${BUILD_PATH:-} ]]; then
	node "$here/build-path.mjs" resolve "$out" "$(resolve "$BUILD_PATH")" "$BUILD_PATH"
else
	node "$here/build-path.mjs" resolve "$out"
fi
cat "$out/refs.json"
