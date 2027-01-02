export type GrammarName = string;

export const GRAMMAR_ENTRY = 'grammar.smtree.ts';

export const BINDINGS_MODULE = 'grammar.bindings.ts';

export const GRAMMAR_LAYERS = ['semmetree', 'top'] as const;

export const BASE_ENTRY = 'base.ts';

export const BOOTSTRAP_INDENT_UNIT = '    ';

export const GRAMMAR_TSCONFIG = 'tsconfig.grammar-smtree.json';


export const PORTABLE_BUILD_FILE = 'portable/build.ts';

export const REFUSED_WORDS_FILE = 'refused-words.ts';

export const PORTABLE_PATHS_FILE = 'portable/paths.ts';

export const PORTABLE_IS_FILE = 'portable/is.ts';

export const PORTABLE_QUERY_FILE = 'portable/query.ts';

export const PORTABLE_PROJECT_FILE = 'portable/project.ts';
export const PORTABLE_STRUCTURES_FILE = 'portable/structures.ts';

export const PORTABLE_MAP_FILE = 'portable/map.ts';

export const NODE_MODEL_FILE = 'node-model.json5';

export const PORTABLE_NODE_MODEL_FILE = 'node-model-portable.json5';

export const PORTABLE_TABLE_FILE = 'portable-build-table.json';

export const PORTABLE_READ_TABLE_FILE = 'portable-read-table.json';

export const GRAMMAR_TYPECHECK_SCRIPT = 'type-check:grammar';

export const GRAMMAR_SHAPE_EMIT_SCRIPT = 'packages/codegen/src/grammar-shapes/emit-grammar-shape.ts';

export const GRAMMAR_TYPECHECK_CEILING = 'grammar-typecheck-ceiling.json';

export function grammarTypePrefix(name: string): string {
	return name.charAt(0).toUpperCase() + name.slice(1);
}

export function languageApiName(grammar: string): string {
	return `${grammarTypePrefix(grammar)}API`;
}

export function upstreamPackage(name: GrammarName): string {
	return `tree-sitter-${name}`;
}

export const UPSTREAM_WASM = 'upstream.wasm';

export function nativeCrateRelDir(name: GrammarName): string {
	return `rust/crates/semmetree-${name}`;
}

export const NATIVE_LOADER = 'index.cjs';

export const NATIVE_TYPINGS = 'index.d.ts';

export const NATIVE_NAPI_CONFIG = 'napi.json';

export const NATIVE_TARGETS = [
	'aarch64-apple-darwin',
	'x86_64-unknown-linux-gnu',
	'x86_64-unknown-linux-musl',
	'aarch64-unknown-linux-gnu',
	'aarch64-unknown-linux-musl',
	'x86_64-pc-windows-msvc'
] as const;

export const NODE_ENGINES = '>=26.0.0';
export const BUN_ENGINES = '>=1.5.0';

export function nativeBinaryName(name: GrammarName): string {
	return `semmetree-${name}`;
}

export function nativePlatformPackage(name: GrammarName): string {
	return `semmetree-${name}`;
}

export function nativeBindingRelDir(name: GrammarName): string {
	return `packages/${name}/native`;
}
