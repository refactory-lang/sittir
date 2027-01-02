#!/usr/bin/env bash
# Usage: rust/build-wasm.sh [typescript python ...]
# Requires the pinned Rust toolchain with wasm32-wasip1, WASI SDK and Node.
set -euo pipefail
cd "$(dirname "$0")/.."

target=wasm32-wasip1
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to the WASI SDK root}"
: "${EMNAPI_LINK_DIR:?Set EMNAPI_LINK_DIR to the directory with the wasm32-wasip1 emnapi archives}"
export CC_wasm32_wasip1="$WASI_SDK_PATH/bin/clang"
export AR_wasm32_wasip1="$WASI_SDK_PATH/bin/llvm-ar"
if [[ ! -f "$EMNAPI_LINK_DIR/libemnapi-basic-napi-rs.a" ]]; then
    echo "Missing libemnapi-basic-napi-rs.a in $EMNAPI_LINK_DIR" >&2
    exit 1
fi

# Discover the grammar crates from their generated readers and printers.
if (( $# == 0 )); then
    for file in rust/crates/semmetree-*/src/render/node.rs; do
        grammar=${file#rust/crates/semmetree-}
        set -- "$@" "${grammar%%/*}"
    done
fi
packages=()
for grammar in "$@"; do
    if [[ ! "$grammar" =~ ^[a-z][a-z0-9_]*$ || ! -f "rust/crates/semmetree-$grammar/src/render/node.rs" ]]; then
        echo "Unknown Semmetree grammar: $grammar" >&2
        exit 1
    fi
    packages+=(-p "semmetree-$grammar")
done

# The arena codec is additive. Each module supports both node storages.
cargo build --locked --target "$target" --profile gate --features arena "${packages[@]}"
out=${CARGO_TARGET_DIR:-target}
mkdir -p "$out/wasm"
for grammar in "$@"; do
    module="$out/$target/gate/semmetree_$grammar.wasm"
    node --input-type=module - "$module" <<'JS'
import { readFileSync } from 'node:fs'
const file = process.argv[2]
const module = new WebAssembly.Module(readFileSync(file))
const names = WebAssembly.Module.exports(module).map(({ name }) => name)
for (const name of ['_initialize', 'napi_register_wasm_v1', 'emnapi_create_env', 'malloc', 'free']) {
    if (!names.includes(name)) throw Error(`${file} does not export ${name}`)
}
const constructor = names.some(name => name.startsWith('__napi_register__create_engine_'))
    ? 'create_engine' : 'SemmetreeEngine_impl'
for (const method of [constructor, 'read', 'render']) {
    if (!names.some(name => name.startsWith(`__napi_register__${method}_`))) {
        throw Error(`${file} does not register ${method}`)
    }
}
JS
    cp "$module" "$out/wasm/$grammar.wasm"
    echo "$out/wasm/$grammar.wasm"
done
