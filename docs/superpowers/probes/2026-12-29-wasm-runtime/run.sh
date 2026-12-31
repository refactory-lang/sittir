#!/usr/bin/env bash
# Execute from a checkout with the native grammar packages and their JS distributions built.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
probe=docs/superpowers/probes/2026-12-29-wasm-runtime
out=${CARGO_TARGET_DIR:-target}/wasm
npm ci --prefix "$probe" --ignore-scripts --no-audit --no-fund
export EMNAPI_LINK_DIR="$PWD/$probe/node_modules/emnapi/lib/wasm32-wasip1"
bash rust/build-wasm.sh
node "$probe/baseline.mjs" "$PWD" "$out"
node "$probe/browser-build.mjs" "$PWD" "$out"
node "$probe/reject.mjs" "$out"
node --expose-gc "$probe/ownership.mjs" "$PWD" "$out"
node "$probe/check.mjs" "$out" typescript python rust csharp java go regex scm
node "$probe/dogfood.mjs" "$PWD"
echo "Serve $out over HTTP and open index.html to run the two-worker check."
