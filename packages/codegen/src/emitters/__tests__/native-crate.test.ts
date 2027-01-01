import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { subset } from 'semver';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackage, grammarPackageDir, nativeCrateDir, nodeRangeOfNodeApi, parserNameOf, workspaceNodeApiLevel } from '../../grammars.ts';
import { BUN_ENGINES, NATIVE_NAPI_CONFIG, NATIVE_TARGETS, NODE_ENGINES } from '@semmetree/model/grammars';
import { nativeCrateFiles } from '../native-crate.ts';

const nativeFloor = nodeRangeOfNodeApi(workspaceNodeApiLevel());
const crateManifest = (grammar: string): string => nativeCrateFiles(grammar).find((file) => file.path === 'package.json')!.contents;
const admitsOnlyLoadable = (range: string): boolean => subset(range, nativeFloor);

describe('a grammar crate builds its binding', () => {
	it('under the release profile for CI and publishing, and the gate profile for local regeneration', () => {
		const pkg = JSON.parse(crateManifest('rust')) as { scripts: Record<string, string> };
		expect(pkg.scripts).toEqual({
			build: 'tsx ../../../scripts/build-native.mts rust --release',
			'build:debug': 'tsx ../../../scripts/build-native.mts rust',
			'build:gate': 'tsx ../../../scripts/build-native.mts rust --profile gate'
		});
	});
});

describe("napi reads a grammar crate's config from its own file", () => {
	it('names the binary, the stem of the platform packages and the targets', () => {
		const config = nativeCrateFiles('rust').find((file) => file.path === NATIVE_NAPI_CONFIG);
		expect(JSON.parse(config?.contents ?? '{}')).toEqual({ binaryName: 'semmetree-rust', packageName: 'semmetree-rust', targets: [...NATIVE_TARGETS] });
	});

	it('keeps the version and the napi config out of the crate manifest: the grammar package holds the one version', () => {
		const pkg = JSON.parse(crateManifest('rust')) as Record<string, unknown>;
		expect(pkg).not.toHaveProperty('version');
		expect(pkg).not.toHaveProperty('napi');
	});
});

describe('every grammar crate holds the generated crate files', () => {
	for (const grammar of allGrammars()) {
		for (const file of nativeCrateFiles(grammar, parserNameOf(grammarPackage(grammar)))) {
			it(`${grammar} ${file.path}`, () => {
				expect(readFileSync(join(nativeCrateDir(grammar), file.path), 'utf8')).toBe(file.contents);
			});
		}
	}
});

describe('a grammar addon links the shared engine', () => {
	const files = nativeCrateFiles('python');
	const crateText = (path: string): string => readFileSync(join(nativeCrateDir('python'), path), 'utf8');
	const buildScript = crateText('build.rs');
	const manifest = files.find((file) => file.path === 'Cargo.toml')!.contents;

	it('finds the engine and std in its own folder: an @loader_path rpath on macOS, a RUNPATH of $ORIGIN on Linux', () => {
		expect(buildScript).toContain('cargo:rustc-cdylib-link-arg=-Wl,-rpath,@loader_path');
		expect(buildScript).toContain('cargo:rustc-cdylib-link-arg=-Wl,-rpath,$ORIGIN');
		expect(buildScript).toContain('cargo:rustc-cdylib-link-arg=-Wl,--enable-new-dtags');
	});

	it('compiles its parser and scanners to allocate through the runtime allocator slots', () => {
		expect(buildScript.match(/allocate_through_runtime\(&mut \w+\);/g)).toHaveLength(2);
		expect(buildScript).toContain('build.define("TREE_SITTER_REUSE_ALLOCATOR", None);');
	});

	it('reaches each slot the engine exports through its import on MSVC', () => {
		expect(buildScript).toContain('std::env::var("DEP_SEMMETREE_ENGINE_ALLOCATOR_SLOTS")');
		expect(buildScript).toContain('build.define(slot, format!("(*__imp_{slot})").as_str());');
	});

	it('depends on the engine, whose build hands it the slot names', () => {
		expect(manifest).toMatch(/^semmetree-engine = \{ workspace = true \}$/m);
	});

	it('declares no tree-sitter of its own, and reaches the one the engine holds', () => {
		expect(manifest).not.toMatch(/^tree-sitter = /m);
		expect(crateText('src/lib.rs')).toContain('use semmetree_core::tree_sitter;');
	});
});

describe('a native addon publishes the one floor of each runtime', () => {
	it('writes them into the crate manifest', () => {
		const pkg = JSON.parse(crateManifest('rust')) as { engines: unknown };
		expect(pkg.engines).toEqual({ bun: BUN_ENGINES, node: NODE_ENGINES });
	});

	it('admits no Node the workspace napi feature cannot load', () => {
		expect(admitsOnlyLoadable(NODE_ENGINES)).toBe(true);
	});
});

describe('a grammar package admits no Node its native addon cannot load', () => {
	for (const grammar of allGrammars()) {
		it(grammar, () => {
			const { engines } = JSON.parse(readFileSync(join(grammarPackageDir(grammar), 'package.json'), 'utf8')) as { engines?: { node?: string } };
			expect(engines?.node).toBeDefined();
			expect(admitsOnlyLoadable(engines!.node!)).toBe(true);
		});
	}

	it('fails a range that admits a Node below the native floor', () => {
		expect(admitsOnlyLoadable('>=20.0.0')).toBe(false);
	});
});
