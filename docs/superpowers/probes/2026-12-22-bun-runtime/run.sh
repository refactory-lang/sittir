#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  echo 'Usage: bash run.sh BUILT_WORKSPACE NEW_OUTPUT_DIRECTORY' >&2
  exit 1
fi
probe=$(cd "$(dirname "$0")" && pwd)
headers=${NODE_HEADERS:-"$(dirname "$(command -v node)")/../include/node"}
test -f "$headers/node_api.h" || { echo 'Set NODE_HEADERS to the directory containing node_api.h' >&2; exit 1; }
mkdir -- "$2"
out=$(cd "$2" && pwd)
node "$probe/prepare.mjs" "$1" "$out/test"
c++ -std=c++17 -Wall -Wextra -Werror -shared -fPIC -I "$headers" \
  "$out/test/probe/native/lifetime.cc" -o "$out/test/probe/native/lifetime.node"

cd "$out/test"
bun compile probe/expose.mjs --asset=packages/rust/native --outfile="$out/expose-aot"
bun compile probe/workload.mjs --asset=packages/rust/native --outfile="$out/workload-aot"
bun compile probe/compat.mjs --asset=packages/{rust,typescript,python,regex,scm}/native \
  --outfile="$out/compat-aot"
bun compile probe/native/lifetime.mjs --outfile="$out/lifetime-aot"
bun probe/compile.mjs probe/expose.mjs "$out/expose-launcher"
node probe/compare.mjs "$(command -v bun)" "$out" > "$out/results.json"
echo "Results written to $out/results.json"
