import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertBunFloor, ensureWasmToolchain, grammarRuntime, grammarRuntimeViolation, runtimeVersion, wasmToolchainInstalled, treeSitterCacheDir, treeSitterCliVersion, treeSitterToolchainIdentity } from '../tree-sitter-cli.ts';

describe('grammarRuntimeViolation', () => {
	it('reads its floors from the codegen package engines', () => {
		expect(grammarRuntimeViolation('node', 'v24.11.9')).toContain('>=24.12.0');
		expect(grammarRuntimeViolation('bun', '1.4.5')).toBe('tree-sitter runs grammar.sittir.ts with the `bun` on PATH, which is 1.4.5; sittir needs bun >=1.5.0');
		expect(grammarRuntimeViolation('bun', '1.5.0')).toBeUndefined();
	});

	it('knows a runtime named by its path, and has no floor for one it does not know', () => {
		expect(grammarRuntimeViolation('/opt/old/node', 'v20.0.0', '>=24.12.0')).toBe(
			'tree-sitter runs grammar.sittir.ts with /opt/old/node, which is v20.0.0; stripping its TypeScript types needs node >=24.12.0'
		);
		expect(grammarRuntimeViolation('deno', '1.0.0')).toBeUndefined();
	});

	it.each(['1.4.5', '1.5.0'])('refuses a path to bun %s, which tree-sitter cannot start', (version) => {
		expect(grammarRuntimeViolation('/opt/bun dir/bun', version)).toBe(
			'tree-sitter starts Bun only by its name, not as /opt/bun dir/bun: put it on PATH as `bun` and set TREE_SITTER_JS_RUNTIME=bun'
		);
	});

	it('names a runtime that does not start, and the way to choose another', () => {
		expect(runtimeVersion(process.execPath)).toMatch(/^v?\d+\./);
		expect(() => runtimeVersion('no-such-runtime')).toThrow(
			/^tree-sitter runs grammar\.sittir\.ts with the `no-such-runtime` on PATH, which did not start \(.+\); install it, or name another runtime with TREE_SITTER_JS_RUNTIME$/
		);
	});

	it.each(['v20.19.0', 'v22.20.0', 'v24.0.0', 'v24.11.9'])('refuses %s below 24.12', (version) => {
		expect(grammarRuntimeViolation('node', version, '>=24.12.0')).toBe(
			`tree-sitter runs grammar.sittir.ts with the \`node\` on PATH, which is ${version}; stripping its TypeScript types needs node >=24.12.0`
		);
	});

	it.each(['v24.12.0', 'v24.22.2', 'v26.10.0'])('accepts %s', (version) => {
		expect(grammarRuntimeViolation('node', version, '>=24.12.0')).toBeUndefined();
	});
});

describe('assertBunFloor', () => {
	it.each(['1.4.5', '1.4.99', '0.9.0'])('refuses bun %s', (version) => {
		expect(() => assertBunFloor(version)).toThrow(`sittir needs bun >=1.5.0, and this is bun ${version}`);
	});

	it.each(['1.5.0', '1.5.1', '1.10.0', '2.0.0'])('accepts bun %s', (version) => {
		expect(() => assertBunFloor(version)).not.toThrow();
	});

	it('asks nothing of a process on Node', () => {
		expect(() => assertBunFloor(({ node: '24.12.0' } as NodeJS.ProcessVersions).bun)).not.toThrow();
	});
});

describe('grammarRuntime', () => {
	const node = { ...process.versions, bun: undefined } as unknown as NodeJS.ProcessVersions;
	const bun = { ...process.versions, bun: '1.5.0' } as NodeJS.ProcessVersions;

	it('is the host this process runs on', () => {
		expect(grammarRuntime({}, node)).toBe('node');
		expect(grammarRuntime({}, bun)).toBe('bun');
	});

	it('is the one TREE_SITTER_JS_RUNTIME names, when it names one', () => {
		expect(grammarRuntime({ TREE_SITTER_JS_RUNTIME: 'node' }, bun)).toBe('node');
		expect(grammarRuntime({ TREE_SITTER_JS_RUNTIME: '' }, bun)).toBe('bun');
	});
});

describe('treeSitterCacheDir', () => {
	it('is under XDG_CACHE_HOME when it is an absolute path', () => {
		expect(treeSitterCacheDir({ XDG_CACHE_HOME: '/xdg/cache' }, 'darwin', '/home/u')).toBe('/xdg/cache/tree-sitter');
	});

	it('is under ~/.cache when XDG_CACHE_HOME is unset or relative', () => {
		expect(treeSitterCacheDir({}, 'linux', '/home/u')).toBe('/home/u/.cache/tree-sitter');
		expect(treeSitterCacheDir({ XDG_CACHE_HOME: 'relative/cache' }, 'darwin', '/home/u')).toBe('/home/u/.cache/tree-sitter');
	});

	it('is under AppData/Local on Windows', () => {
		expect(treeSitterCacheDir({ XDG_CACHE_HOME: '/xdg/cache' }, 'win32', '/home/u')).toBe(join('/home/u', 'AppData', 'Local', 'tree-sitter'));
	});
});

describe('the wasm toolchain identity', () => {
	let cache: string;
	let env: NodeJS.ProcessEnv;

	const install = (dir: string, version: string): void => {
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, '.version'), version);
	};

	const executable = (dir: string, name: string, versionLine: string): string => {
		mkdirSync(join(dir, 'bin'), { recursive: true });
		const file = join(dir, 'bin', name);
		writeFileSync(file, `#!/bin/sh\necho '${versionLine}'\necho 'second line'\n`);
		chmodSync(file, 0o755);
		return file;
	};

	beforeEach(() => {
		cache = mkdtempSync(join(tmpdir(), 'sittir-wasm-toolchain-'));
		env = { XDG_CACHE_HOME: cache };
		install(join(cache, 'tree-sitter', 'wasi-sdk'), '34.0');
		install(join(cache, 'tree-sitter', 'binaryen'), '132');
	});
	afterEach(() => rmSync(cache, { recursive: true, force: true }));

	it('names the CLI and the version of each toolchain the CLI builds wasm with', () => {
		expect(treeSitterToolchainIdentity(env).split('\0')).toEqual([`tree-sitter-cli ${treeSitterCliVersion()}`, 'wasi-sdk 34.0', 'binaryen 132']);
	});

	it('changes when a toolchain is replaced by another version', () => {
		const before = treeSitterToolchainIdentity(env);
		install(join(cache, 'tree-sitter', 'binaryen'), '133');
		expect(treeSitterToolchainIdentity(env)).not.toBe(before);
	});

	it('identifies a toolchain TREE_SITTER_WASI_SDK_PATH or TREE_SITTER_BINARYEN_PATH names by its executable, which has no version file', () => {
		executable(join(cache, 'own-sdk'), 'clang', 'clang version 19.1.5-wasi-sdk');
		executable(join(cache, 'own-binaryen'), 'wasm-opt', 'wasm-opt version 140');
		const own = { ...env, TREE_SITTER_WASI_SDK_PATH: join(cache, 'own-sdk'), TREE_SITTER_BINARYEN_PATH: join(cache, 'own-binaryen') };
		expect(treeSitterToolchainIdentity(own).split('\0').slice(1)).toEqual(['wasi-sdk clang version 19.1.5-wasi-sdk', 'binaryen wasm-opt version 140']);
	});

	it('changes when a named toolchain executable reports another version', () => {
		executable(join(cache, 'own-binaryen'), 'wasm-opt', 'wasm-opt version 140');
		const own = { ...env, TREE_SITTER_BINARYEN_PATH: join(cache, 'own-binaryen') };
		const before = treeSitterToolchainIdentity(own);
		executable(join(cache, 'own-binaryen'), 'wasm-opt', 'wasm-opt version 141');
		expect(treeSitterToolchainIdentity(own)).not.toBe(before);
	});

	it('names a missing named executable without throwing', () => {
		const sdk = join(cache, 'own-sdk');
		mkdirSync(sdk);
		expect(treeSitterToolchainIdentity({ ...env, TREE_SITTER_WASI_SDK_PATH: sdk }).split('\0')[1]).toBe(`wasi-sdk: no ${join(sdk, 'bin', 'clang')}`);
	});

	it('names a missing version file without throwing, so it can never equal an identity a generation recorded', () => {
		rmSync(join(cache, 'tree-sitter', 'wasi-sdk', '.version'));
		const file = join(cache, 'tree-sitter', 'wasi-sdk', '.version');
		expect(treeSitterToolchainIdentity(env).split('\0')[1]).toBe(`wasi-sdk: no ${file}`);
	});

	it('is installed only when every toolchain is', () => {
		expect(wasmToolchainInstalled(env)).toBe(true);
		rmSync(join(cache, 'tree-sitter', 'binaryen', '.version'));
		expect(wasmToolchainInstalled(env)).toBe(false);
		executable(join(cache, 'own-binaryen'), 'wasm-opt', 'wasm-opt version 140');
		expect(wasmToolchainInstalled({ ...env, TREE_SITTER_BINARYEN_PATH: join(cache, 'own-binaryen') })).toBe(true);
		expect(wasmToolchainInstalled({ ...env, TREE_SITTER_BINARYEN_PATH: join(cache, 'none') })).toBe(false);
	});

	it('leaves an installed toolchain alone', () => {
		const installer = vi.fn();
		ensureWasmToolchain(env, installer);
		expect(installer).not.toHaveBeenCalled();
	});

	it('installs a missing toolchain', () => {
		rmSync(join(cache, 'tree-sitter', 'binaryen'), { recursive: true });
		const installer = vi.fn(() => install(join(cache, 'tree-sitter', 'binaryen'), '132'));
		ensureWasmToolchain(env, installer);
		expect(installer).toHaveBeenCalledOnce();
		expect(treeSitterToolchainIdentity(env).split('\0')[2]).toBe('binaryen 132');
	});

	it('fails naming the version file when installing leaves it missing', () => {
		rmSync(join(cache, 'tree-sitter', 'binaryen'), { recursive: true });
		expect(() => ensureWasmToolchain(env, () => {})).toThrow(join(cache, 'tree-sitter', 'binaryen', '.version'));
	});

	it('accepts a named toolchain with its executable and no version file, without installing', () => {
		executable(join(cache, 'own-sdk'), 'clang', 'clang version 19.1.5-wasi-sdk');
		const installer = vi.fn();
		ensureWasmToolchain({ ...env, TREE_SITTER_WASI_SDK_PATH: join(cache, 'own-sdk') }, installer);
		expect(installer).not.toHaveBeenCalled();
	});

	it('fails naming the executable a named toolchain lacks, without installing', () => {
		const sdk = join(cache, 'own-sdk');
		mkdirSync(sdk);
		const installer = vi.fn();
		expect(() => ensureWasmToolchain({ ...env, TREE_SITTER_WASI_SDK_PATH: sdk }, installer)).toThrow(join(sdk, 'bin', 'clang'));
		expect(installer).not.toHaveBeenCalled();
	});
});
