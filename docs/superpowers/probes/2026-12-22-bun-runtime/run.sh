#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
  echo 'Usage: bash run.sh BUILT_WORKSPACE NEW_OUTPUT_DIRECTORY' >&2
  exit 1
fi
probe=$(cd "$(dirname "$0")" && pwd)
cli=$(cd "$probe/../../../.." && pwd)/packages/cli/src/cli.ts
headers=${NODE_HEADERS:-"$(dirname "$(command -v node)")/../include/node"}
test -f "$headers/node_api.h" || { echo 'Set NODE_HEADERS to the directory containing node_api.h' >&2; exit 1; }
mkdir -- "$2"
out=$(cd "$2" && pwd)
node "$probe/prepare.mjs" "$1" "$out/test"
c++ -std=c++17 -Wall -Wextra -Werror -shared -fPIC -I "$headers" \
  "$out/test/probe/native/lifetime.cc" -o "$out/test/probe/native/lifetime.node"

cd "$out/test"
for program in expose workload compat; do
  bun "$cli" compile "probe/$program.mjs" --outfile "$out/$program-bytecode"
  bun "$cli" compile "probe/$program.mjs" --outfile "$out/$program-aot" --aot
done
# This entry loads its own addon, which links nothing beside it. Bytecode needs it named; AOT finds it.
bun build --compile --bytecode --format=esm --target=bun probe/native/lifetime.mjs \
  --asset=probe/native/lifetime.node --outfile "$out/lifetime-bytecode"
bun compile probe/native/lifetime.mjs --outfile="$out/lifetime-aot"
node probe/compare.mjs "$(command -v bun)" "$out" > "$out/results.json"
echo "Results written to $out/results.json"
