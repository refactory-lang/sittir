#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
probe="$PWD/docs/superpowers/probes/2026-12-29-wasm-runtime"
here="$PWD/docs/superpowers/probes/2026-12-31-wasm-shared-engine"
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to the WASI SDK 35 root}"
export WASI_SDK_PATH="$(cd "$WASI_SDK_PATH" && pwd)"
export EMNAPI_LINK_DIR="$probe/node_modules/emnapi/lib/wasm32-wasip1"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}/shared-wasm-probe"
mkdir -p "$CARGO_TARGET_DIR"
CARGO_TARGET_DIR="$(cd "$CARGO_TARGET_DIR" && pwd)"
export CARGO_TARGET_WASM32_WASIP1_LINKER="$here/link.py"
export SITTIR_SHARED_OUT="$CARGO_TARGET_DIR/sides"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-1}"
site="$CARGO_TARGET_DIR/site"
mkdir -p "$SITTIR_SHARED_OUT" "$site"
npm ci --prefix "$probe" --ignore-scripts --no-audit --no-fund
# Cargo caches the static outputs, but does not track the linker's auxiliary files.
# Force just these two final links on a repeat run.
cargo clean --locked --target wasm32-wasip1 --profile gate -p sittir-typescript -p sittir-python
rm -f "$SITTIR_SHARED_OUT"/{typescript,python}.{private,shared}.wasm
bash rust/build-wasm.sh typescript python
python3 "$here/link.py"
cp "$CARGO_TARGET_DIR"/wasm/{typescript,python}.wasm "$site/"
cp "$SITTIR_SHARED_OUT"/{engine,typescript,python}.{private,shared}.wasm "$site/"
cp "$SITTIR_SHARED_OUT"/engine.{private,shared}.trim.wasm "$site/"
node "$here/audit.mjs" "$site"
node "$probe/baseline.mjs" "$PWD" "$site" typescript python
node "$here/bundle.mjs" "$CARGO_TARGET_DIR/bundles"
cp "$CARGO_TARGET_DIR"/bundles/{typescript,python}.mjs "$site/"
node "$here/bundle.mjs" "$CARGO_TARGET_DIR/counters" --count
for lang in typescript python; do
    cp "$CARGO_TARGET_DIR/counters/$lang.mjs" "$site/$lang.count.mjs"
done
"$probe/node_modules/.bin/esbuild" "$here/translation.mjs" --bundle --format=esm --outfile="$site/translation.mjs"
node "$here/native-translation.mjs" "$site"
cp "$here"/{layouts,results,workload}.mjs "$here"/compare{.html,.mjs,-worker.mjs} "$site/"
echo "Serve $site on localhost and open /compare.html?rounds=13&placement or /compare.html?rounds=5&trim"
