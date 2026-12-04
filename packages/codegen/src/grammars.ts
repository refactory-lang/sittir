import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

export type GrammarName = string;

export interface GrammarPackage {
	readonly name: GrammarName;
	readonly dir: string;
	readonly stable: boolean;
	readonly displayName: string | undefined;
}

export const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
export const PACKAGES_DIR = join(REPO_ROOT, 'packages');
export const GRAMMAR_ENTRY = 'grammar.sittir.ts';
export const BINDINGS_MODULE = 'grammar.bindings.ts';
export const GRAMMAR_LAYERS = ['sittir', 'top'] as const;
export type GrammarLayer = (typeof GRAMMAR_LAYERS)[number];
export const BASE_ENTRY = 'base.ts';
export const BOOTSTRAP_INDENT_UNIT = '    ';
export const GRAMMAR_TSCONFIG = 'tsconfig.grammar-sittir.json';
export const PORTABLE_TYPE_TESTS = 'tests/*.portable.test-d.ts';
export const PORTABLE_FITS_TEST = PORTABLE_TYPE_TESTS.replace('*', 'map-fits');
export const PORTABLE_SURFACE_FILE = 'portable/index.ts';
export const PORTABLE_BUILD_FILE = 'portable/build.ts';
export const PORTABLE_TABLE_FILE = 'portable/table.ts';
export const PORTABLE_MAP_FILE = 'portable/map.ts';
export const NODE_MODEL_FILE = 'node-model.json5';
export const PORTABLE_NODE_MODEL_FILE = 'node-model-portable.json5';
export type NodeModelFile = typeof NODE_MODEL_FILE | typeof PORTABLE_NODE_MODEL_FILE;
export const GRAMMAR_TYPECHECK_SCRIPT = 'type-check:grammar';

export const GRAMMAR_SHAPE_EMIT_SCRIPT = 'packages/codegen/src/grammar-shapes/emit-grammar-shape.ts';
export const GRAMMAR_TYPECHECK_CEILING = 'grammar-typecheck-ceiling.json';

let discovered: readonly GrammarPackage[] | undefined;

export function grammarPackages(): readonly GrammarPackage[] {
	discovered ??= readdirSync(PACKAGES_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && existsSync(join(PACKAGES_DIR, entry.name, GRAMMAR_ENTRY)))
		.map((entry) => grammarPackage(entry.name))
		.sort((a, b) => a.name.localeCompare(b.name));
	return discovered;
}

export function allGrammars(): readonly GrammarName[] {
	return grammarPackages().map((g) => g.name);
}

export function stableGrammars(): readonly GrammarName[] {
	return grammarPackages()
		.filter((g) => g.stable)
		.map((g) => g.name);
}

export function isGrammar(name: string): boolean {
	return grammarPackages().some((g) => g.name === name);
}

export function isStableGrammar(name: string): boolean {
	return grammarPackages().some((g) => g.name === name && g.stable);
}

export function assertGrammar(name: string): GrammarName {
	if (!isGrammar(name)) {
		throw new Error(`unknown grammar '${name}' — known: ${allGrammars().join(', ')}`);
	}
	return name;
}

export function grammarPackageDir(name: GrammarName): string {
	return join(PACKAGES_DIR, name);
}

export function grammarPackage(name: GrammarName, dir: string = grammarPackageDir(name)): GrammarPackage {
	const manifestPath = join(dir, 'package.json');
	const manifest = existsSync(manifestPath)
		? (JSON.parse(readFileSync(manifestPath, 'utf8')) as { sittir?: { stable?: boolean; displayName?: string } })
		: {};
	return { name, dir, stable: manifest.sittir?.stable === true, displayName: manifest.sittir?.displayName };
}

export function sittirDirOf(pkg: Pick<GrammarPackage, 'dir'>): string {
	return join(pkg.dir, '.sittir');
}

export function nodeModelPath(grammar: GrammarName, file: NodeModelFile): string {
	return join(sittirDirOf({ dir: grammarPackageDir(grammar) }), file);
}

export function moduleSpecifier(from: string, to: string): string {
	const path = posix.relative(posix.dirname(from), to).replace(/\.ts$/, '.js');
	return path.startsWith('.') ? path : `./${path}`;
}

export interface UpstreamGrammarEntry {
	readonly name?: unknown;
	readonly path?: unknown;
	readonly 'file-types'?: unknown;
}

function upstreamDirOf(pkg: Pick<GrammarPackage, 'dir' | 'name'>): string | undefined {
	const upstream = join('node_modules', upstreamPackage(pkg.name));
	for (let dir = pkg.dir; ; dir = dirname(dir)) {
		const candidate = join(dir, upstream);
		if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
		if (dirname(dir) === dir) return undefined;
	}
}

export function upstreamConfigPath(pkg: Pick<GrammarPackage, 'dir' | 'name'>): string | undefined {
	const packageDir = upstreamDirOf(pkg);
	if (packageDir === undefined) return undefined;
	const configPath = join(packageDir, 'tree-sitter.json');
	return existsSync(configPath) ? configPath : undefined;
}

export function upstreamGrammarEntry(pkg: Pick<GrammarPackage, 'dir' | 'name'>): { readonly entry: UpstreamGrammarEntry; readonly configPath: string } {
	const configPath = upstreamConfigPath(pkg);
	if (configPath === undefined) throw new Error(`upstreamGrammarEntry: ${upstreamPackage(pkg.name)} has no tree-sitter.json`);
	const config = JSON.parse(readFileSync(configPath, 'utf8')) as { grammars?: readonly UpstreamGrammarEntry[] };
	const entries = config.grammars ?? [];
	const entry = entries.length === 1 ? entries[0] : entries.find((candidate) => candidate.name === pkg.name);
	if (entry === undefined) {
		throw new Error(`upstreamGrammarEntry: ${configPath} declares ${entries.length} grammars and none is named "${pkg.name}"`);
	}
	return { entry, configPath };
}

function grammarNameAt(path: string): string {
	return (JSON.parse(readFileSync(path, 'utf8')) as { name: string }).name;
}

export function parserNameOf(pkg: Pick<GrammarPackage, 'dir' | 'name'>): string {
	const generated = join(sittirDirOf(pkg), 'src', 'grammar.json');
	if (existsSync(generated)) return grammarNameAt(generated);
	if (upstreamConfigPath(pkg) === undefined) return pkg.name;
	const { entry, configPath } = upstreamGrammarEntry(pkg);
	const upstream = join(dirname(configPath), typeof entry.path === 'string' ? entry.path : '.', 'src', 'grammar.json');
	if (existsSync(upstream)) return grammarNameAt(upstream);
	if (typeof entry.name !== 'string') throw new Error(`parserNameOf: the grammar entry of "${pkg.name}" in ${configPath} has no name`);
	return entry.name;
}

export function topLayerPath(pkg: Pick<GrammarPackage, 'dir'>): string {
	const generated = join(pkg.dir, BINDINGS_MODULE);
	return existsSync(generated) ? generated : join(pkg.dir, GRAMMAR_ENTRY);
}

export function layerPath(pkg: Pick<GrammarPackage, 'dir'>, layer: GrammarLayer): string {
	return layer === 'top' ? topLayerPath(pkg) : join(pkg.dir, GRAMMAR_ENTRY);
}

export function grammarDisplayName(name: GrammarName): string {
	const declared = grammarPackages().find((g) => g.name === name)?.displayName;
	if (declared !== undefined) return declared;
	return name
		.split('_')
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join('');
}

export function grammarTypePrefix(name: string): string {
	return name.charAt(0).toUpperCase() + name.slice(1);
}

export function grammarNodeTypeName(grammar: string): string {
	return `${grammarTypePrefix(grammar)}Node`;
}

export function languageApiName(grammar: string): string {
	return `${grammarTypePrefix(grammar)}API`;
}

export function upstreamPackage(name: GrammarName): string {
	return `tree-sitter-${name}`;
}

export const UPSTREAM_WASM = 'upstream.wasm';

export const UPSTREAM_GENERATION_CONFLICTS: Readonly<Partial<Record<GrammarName, readonly (readonly string[])[]>>> = {
	typescript: [
		['primary_expression', 'variable_declarator'],
		['assignment_expression', '_initializer']
	]
};

export function packageRequire(pkg: Pick<GrammarPackage, 'dir'>): NodeJS.Require {
	return createRequire(join(pkg.dir, 'package.json'));
}

export function grammarRequire(name: GrammarName): NodeJS.Require {
	return packageRequire({ dir: grammarPackageDir(name) });
}

export function nativeCrateRelDir(name: GrammarName): string {
	return `rust/crates/sittir-${name}`;
}

export function nativeCrateDir(name: GrammarName): string {
	return join(REPO_ROOT, nativeCrateRelDir(name));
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

export type NativeTarget = (typeof NATIVE_TARGETS)[number];

const SHARED_ENGINE = '-C prefer-dynamic';
const STATIC_MUSL_OFF = '-C target-feature=-crt-static';

export const NATIVE_RUSTFLAGS: Readonly<Record<NativeTarget, readonly string[]>> = {
	'aarch64-apple-darwin': [SHARED_ENGINE],
	'x86_64-unknown-linux-gnu': [SHARED_ENGINE],
	'x86_64-unknown-linux-musl': [SHARED_ENGINE, STATIC_MUSL_OFF],
	'aarch64-unknown-linux-gnu': [SHARED_ENGINE],
	'aarch64-unknown-linux-musl': [SHARED_ENGINE, STATIC_MUSL_OFF],
	'x86_64-pc-windows-msvc': [SHARED_ENGINE]
};

const isNativeTarget = (target: string): target is NativeTarget => Object.hasOwn(NATIVE_RUSTFLAGS, target);

export function nativeBuildEnv(target: string, env: NodeJS.ProcessEnv, driverFlags: readonly string[] = []): NodeJS.ProcessEnv {
	if (!isNativeTarget(target)) throw new Error(`${target} has no row in NATIVE_RUSTFLAGS`);
	if (env.CARGO_ENCODED_RUSTFLAGS) throw new Error('CARGO_ENCODED_RUSTFLAGS overrides the native rustflags table; set RUSTFLAGS instead');
	const inherited = env.RUSTFLAGS?.trim();
	return { ...env, RUSTFLAGS: [...NATIVE_RUSTFLAGS[target], ...(inherited ? [inherited] : []), ...driverFlags].join(' ') };
}

export const NODE_ENGINES = '>=24.12.0';

export const NODE_API_NODE_RANGES: Readonly<Partial<Record<number, string>>> = {
	9: '^18.17.0 || ^20.3.0 || >=21.1.0',
	10: '^22.14.0 || >=23.6.0'
};

export function nodeRangeOfNodeApi(level: number): string {
	const range = NODE_API_NODE_RANGES[level];
	if (range === undefined) throw new Error(`Node-API ${level} has no Node range in NODE_API_NODE_RANGES`);
	return range;
}

interface CargoMetadata {
	readonly packages: readonly { readonly dependencies: readonly { readonly name: string; readonly features: readonly string[] }[] }[];
}

export function workspaceNodeApiLevel(): number {
	const metadata = JSON.parse(execFileSync('cargo', ['metadata', '--no-deps', '--format-version', '1'], { cwd: REPO_ROOT, encoding: 'utf8' })) as CargoMetadata;
	const levels = metadata.packages
		.flatMap((pkg) => pkg.dependencies)
		.filter((dependency) => dependency.name === 'napi')
		.flatMap((dependency) => dependency.features)
		.flatMap((feature) => /^napi(\d+)$/.exec(feature)?.slice(1) ?? [])
		.map(Number);
	if (levels.length === 0) throw new Error('no workspace crate enables a napiN feature on napi');
	return Math.max(...levels);
}

export function nativeBinaryName(name: GrammarName): string {
	return `sittir-${name}`;
}

export function nativePlatformPackage(name: GrammarName): string {
	return `sittir-${name}`;
}

export function nativeBindingRelDir(name: GrammarName): string {
	return `packages/${name}/native`;
}

export function nativeBindingDir(name: GrammarName): string {
	return join(REPO_ROOT, nativeBindingRelDir(name));
}

interface ExportTarget {
	readonly import?: string;
}

export function sourceAliases(): { find: string; replacement: string }[] {
	const aliases: { find: string; replacement: string }[] = [];
	for (const entry of readdirSync(PACKAGES_DIR, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const dir = join(PACKAGES_DIR, entry.name);
		const manifestPath = join(dir, 'package.json');
		if (!existsSync(manifestPath)) continue;
		const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
			name?: string;
			exports?: Record<string, ExportTarget>;
		};
		if (!manifest.name || !manifest.exports) continue;
		for (const [subpath, target] of Object.entries(manifest.exports)) {
			if (!target.import) continue;
			const source = target.import.replace(/^\.\/dist\//, 'src/').replace(/\.js$/, '.ts');
			if (!existsSync(join(dir, source))) continue;
			aliases.push({
				find: subpath === '.' ? manifest.name : `${manifest.name}/${subpath.replace(/^\.\//, '')}`,
				replacement: join(dir, source)
			});
		}
	}
	return aliases.sort((a, b) => b.find.length - a.find.length);
}
