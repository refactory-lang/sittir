import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, relative, sep, win32 } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BuildSetting, assertNativeBinaryFresh, hostBinaryFreshnessFor, hostBinaryName, llvmTool, nativeBuildConfig, nativeBuildFingerprint, nativeBuildFreshness, nativeBuildStamp, unstrippedBinaryPath, unstrippedReleaseBinary, writeNativeBuildStamp } from '../native-binary-freshness.ts';
import { linkerMapOf } from '@semmetree/model/native-binary-freshness';
import { posixRelative } from '../../util/files.ts';

const TOOLCHAIN = 'rustc 1.90.0 (host: aarch64-apple-darwin)';
const BINARY = hostBinaryName('rust');

let outer: string;
let root: string;
let BUILD_ENV: NodeJS.ProcessEnv;
let current: BuildSetting;

const configKey = (file: string): string => file.split(sep).join(posix.sep);

function write(rel: string, contents: string): void {
	mkdirSync(dirname(join(root, rel)), { recursive: true });
	writeFileSync(join(root, rel), contents);
}

beforeEach(() => {
	outer = mkdtempSync(join(tmpdir(), 'semmetree-native-freshness-'));
	root = join(outer, 'checkout');
	BUILD_ENV = { PATH: '/usr/bin', CARGO_HOME: join(outer, 'cargo-home') };
	current = { toolchain: TOOLCHAIN, env: BUILD_ENV };
	write('Cargo.toml', '[workspace]\n');
	write('Cargo.lock', 'version = 4\n');
	write('rust-toolchain.toml', '[toolchain]\nchannel = "1.90"\n');
	write('pnpm-lock.yaml', "lockfileVersion: '9.0'\n");
	write('scripts/build-native.mts', "import { cargoArgs } from './native-args.mts';\nexport const build = cargoArgs;\n");
	write('scripts/native-args.mts', 'export const cargoArgs = [];\n');
	write('rust/crates/semmetree-core/package.json', '{}\n');
	write('rust/crates/semmetree-rust/package.json', '{"scripts":{"build:gate":"node ../../../scripts/build-native.mts rust --profile gate"}}\n');
	write('rust/crates/semmetree-core/Cargo.toml', '[package]\n[dependencies]\nsemmetree-node-macros = { path = "../semmetree-node-macros" }\n');
	write('rust/crates/semmetree-core/build.rs', 'fn main() {}\n');
	write('rust/crates/semmetree-core/src/lib.rs', 'pub fn core() {}\n');
	write('rust/crates/semmetree-node-macros/Cargo.toml', '[package]\n');
	write('rust/crates/semmetree-node-macros/src/lib.rs', 'pub fn macros() {}\n');
	write('rust/crates/semmetree-unused/src/lib.rs', 'pub fn unused() {}\n');
	write('rust/crates/semmetree-rust/Cargo.toml', '[package]\n[dependencies]\nsemmetree-core = { path = "../semmetree-core" }\n');
	write('rust/crates/semmetree-rust/napi.json', '{"binaryName":"semmetree-rust"}\n');
	write('rust/crates/semmetree-rust/build.rs', 'fn main() {}\n');
	write('rust/crates/semmetree-rust/src/lib.rs', 'pub fn grammar() {}\n');
	write('packages/rust/.smtree/src/parser.c', 'int parser;\n');
	write('packages/rust/.smtree/src/scanner.c', '#include "tree_sitter/parser.h"\n#include <wctype.h>\n#include "../../common/scanner.h"\n');
	write('packages/rust/.smtree/src/tree_sitter/parser.h', 'typedef int TSLexer;\n');
	write('packages/rust/common/scanner.h', '#include "inner.h"\nint shared;\n');
	write('packages/rust/common/inner.h', 'int inner;\n');
	write(`packages/rust/native/${BINARY}`, 'binary v1');
	writeNativeBuildStamp(root, 'rust', 'gate', BINARY, nativeBuildFingerprint(root, 'rust', current));
});
afterEach(() => rmSync(outer, { recursive: true, force: true }));

describe('native build freshness', () => {
	it('is fresh right after the build that stamped it', () => {
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: false })]);
		expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: true, reason: 'built from the current native inputs (gate)' });
		expect(() => assertNativeBinaryFresh(root, 'rust')).not.toThrow();
	});

	for (const input of [
		'rust/crates/semmetree-core/src/lib.rs',
		'rust/crates/semmetree-core/build.rs',
		'rust/crates/semmetree-node-macros/src/lib.rs',
		'rust/crates/semmetree-rust/src/lib.rs',
		'rust/crates/semmetree-rust/Cargo.toml',
		'packages/rust/.smtree/src/parser.c',
		'packages/rust/common/scanner.h',
		'packages/rust/common/inner.h',
		'Cargo.toml',
		'Cargo.lock',
		'rust-toolchain.toml',
		'pnpm-lock.yaml',
		'rust/crates/semmetree-core/package.json',
		'rust/crates/semmetree-rust/package.json',
		'rust/crates/semmetree-rust/napi.json',
		'scripts/build-native.mts',
		'scripts/native-args.mts'
	]) {
		it(`is stale once ${input} changes`, () => {
			write(input, `${readFileSync(join(root, input), 'utf8')}changed\n`);
			expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: true, reason: `${input} changed since the build` })]);
			expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: false, reason: `${input} changed since the build` });
			expect(() => assertNativeBinaryFresh(root, 'rust')).toThrow(`${input} changed since the build`);
		});
	}

	it('is stale when a native input is edited while the build runs', () => {
		const built = nativeBuildFingerprint(root, 'rust', current);
		write('rust/crates/semmetree-rust/src/lib.rs', 'pub fn edited_mid_build() {}\n');
		write(`packages/rust/native/${BINARY}`, 'binary v2');
		writeNativeBuildStamp(root, 'rust', 'gate', BINARY, built);
		expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: false, reason: 'rust/crates/semmetree-rust/src/lib.rs changed since the build' });
	});

	it('is not fresh for a regeneration when cargo configuration is edited while the build runs', () => {
		const built = nativeBuildFingerprint(root, 'rust', current);
		write('.cargo/config.toml', '[build]\nrustflags = ["-C", "opt-level=1"]\n');
		writeNativeBuildStamp(root, 'rust', 'gate', BINARY, built);
		expect(nativeBuildFreshness(root, 'rust', 'gate', current).reason).toBe(`${configKey(join(root, '.cargo/config.toml'))} changed since the build`);
	});

	it('stays fresh when a crate the grammar crate does not depend on changes', () => {
		write('rust/crates/semmetree-unused/src/lib.rs', 'pub fn changed() {}\n');
		expect(nativeBuildFreshness(root, 'rust', 'gate', current).fresh).toBe(true);
	});

	it('is stale once a native source is added', () => {
		write('rust/crates/semmetree-core/src/added.rs', 'pub fn added() {}\n');
		expect(nativeBuildFreshness(root, 'rust', 'gate', current).reason).toBe('rust/crates/semmetree-core/src/added.rs changed since the build');
	});

	it('is stale when the binary is not the one the build wrote', () => {
		write(`packages/rust/native/${BINARY}`, 'binary v2');
		expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: false, reason: `${BINARY} is not the binary the last build wrote` });
	});

	it('is stale with no build stamp', () => {
		rmSync(join(root, 'node_modules'), { recursive: true, force: true });
		expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: false, reason: 'no record of the build that wrote the binary' });
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: true })]);
	});

	it('is not fresh, and has nothing to report, with no binary', () => {
		rmSync(join(root, 'packages/rust/native'), { recursive: true, force: true });
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([]);
		expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: false, reason: 'no native binary' });
	});
});

describe('what only a rebuild cares about', () => {
	it('serves validation under any profile, but a regeneration only under the profile it was built with', () => {
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: false, profile: 'gate' })]);
		expect(nativeBuildFreshness(root, 'rust', 'release', current)).toEqual({ fresh: false, reason: 'built under the gate profile, not release' });
	});

	it('serves validation under another toolchain, but not a regeneration', () => {
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: false })]);
		expect(nativeBuildFreshness(root, 'rust', 'gate', { ...current, toolchain: 'rustc 1.91.0' })).toEqual({ fresh: false, reason: 'the rust toolchain changed since the build' });
	});

	it('serves validation under other build flags, but not a regeneration', () => {
		expect(nativeBuildFreshness(root, 'rust', 'gate', { ...current, env: { ...BUILD_ENV, RUSTFLAGS: '-C opt-level=1' } })).toEqual({
			fresh: false,
			reason: 'RUSTFLAGS changed since the build'
		});
		expect(nativeBuildFreshness(root, 'rust', 'gate', { ...current, env: { ...BUILD_ENV, CARGO_PROFILE_GATE_OPT_LEVEL: '1' } }).reason).toBe(
			'CARGO_PROFILE_GATE_OPT_LEVEL changed since the build'
		);
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: false })]);
	});

	it('is not fresh for a regeneration once cargo configuration changes', () => {
		write('.cargo/config.toml', '[profile.gate]\nopt-level = 1\n');
		expect(nativeBuildFreshness(root, 'rust', 'gate', current)).toEqual({ fresh: false, reason: `${configKey(join(root, '.cargo/config.toml'))} changed since the build` });
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: false })]);
	});

	it('keys a cargo configuration file the same from the checkout and from a tree inside it', () => {
		write('.cargo/config.toml', '[build]\nrustflags = ["-C", "opt-level=1"]\n');
		mkdirSync(join(outer, 'cargo-home'), { recursive: true });
		writeFileSync(join(outer, 'cargo-home/config.toml'), '[net]\nretry = 3\n');
		const nested = join(root, 'scratchpad/wt-inside');
		mkdirSync(join(nested, 'rust/crates/semmetree-rust'), { recursive: true });
		expect(nativeBuildConfig(nested, 'rust', BUILD_ENV)).toEqual(nativeBuildConfig(root, 'rust', BUILD_ENV));
	});

	for (const [where, path] of [
		['in the crate it builds', 'checkout/rust/crates/semmetree-rust/.cargo/config.toml'],
		['above the checkout', '.cargo/config.toml'],
		['in the cargo home', 'cargo-home/config.toml']
	] as const) {
		it(`is not fresh for a regeneration once cargo configuration ${where} changes`, () => {
			mkdirSync(dirname(join(outer, path)), { recursive: true });
			writeFileSync(join(outer, path), '[build]\nrustflags = ["-C", "opt-level=1"]\n');
			expect(nativeBuildFreshness(root, 'rust', 'gate', current).reason).toBe(`${configKey(join(outer, path))} changed since the build`);
		});
	}

	for (const variable of [
		'CC',
		'CFLAGS',
		'CXXFLAGS',
		'CFLAGS_aarch64_apple_darwin',
		'TARGET_CC',
		'HOST_CFLAGS',
		'AR',
		'RUSTC',
		'RUSTC_WORKSPACE_WRAPPER',
		'CARGO_TARGET_AARCH64_APPLE_DARWIN_RUSTFLAGS',
		'CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER'
	]) {
		it(`is not fresh for a regeneration once ${variable} changes`, () => {
			expect(nativeBuildFreshness(root, 'rust', 'gate', { ...current, env: { ...BUILD_ENV, [variable]: 'changed' } }).reason).toBe(
				`${variable} changed since the build`
			);
		});
	}

	it('stays fresh when only where cargo puts its output changes', () => {
		expect(nativeBuildFreshness(root, 'rust', 'gate', { ...current, env: { ...BUILD_ENV, CARGO_TARGET_DIR: '/elsewhere', CARGO_BUILD_TARGET_DIR: '/elsewhere' } }).fresh).toBe(true);
	});
});

describe('binaries for other targets', () => {
	it('stays fresh when only the number of build jobs changes', () => {
		expect(nativeBuildFreshness(root, 'rust', 'gate', { ...current, env: { ...BUILD_ENV, CARGO_BUILD_JOBS: '2' } }).fresh).toBe(true);
		expect(nativeBuildConfig(root, 'rust', { ...BUILD_ENV, CARGO_BUILD_JOBS: '2' })).toEqual(nativeBuildConfig(root, 'rust', BUILD_ENV));
	});

	it('judges only the binary the host loads', () => {
		write('packages/rust/native/semmetree-rust.some-other-target.node', 'foreign');
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ rel: `packages/rust/native/${BINARY}`, stale: false })]);
		expect(nativeBuildFreshness(root, 'rust', 'gate', current).fresh).toBe(true);
	});

	it('keeps the host stamp when another target is built', () => {
		write('packages/rust/native/semmetree-rust.some-other-target.node', 'foreign');
		writeNativeBuildStamp(root, 'rust', 'release', 'semmetree-rust.some-other-target.node', nativeBuildFingerprint(root, 'rust', current));
		expect(nativeBuildFreshness(root, 'rust', 'gate', current).fresh).toBe(true);
	});
});

describe('a binary built elsewhere', () => {
	it('validates in a checkout that receives the binary and its stamp, with no rust toolchain', () => {
		const consumer = mkdtempSync(join(tmpdir(), 'semmetree-native-consumer-'));
		try {
			for (const rel of ['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', 'pnpm-lock.yaml', 'scripts', 'rust', 'packages/rust/.smtree', 'packages/rust/common']) cpSync(join(root, rel), join(consumer, rel), { recursive: true });
			cpSync(join(root, 'packages/rust/native'), join(consumer, 'packages/rust/native'), { recursive: true });
			cpSync(join(root, 'node_modules'), join(consumer, 'node_modules'), { recursive: true });
			expect(() => assertNativeBinaryFresh(consumer, 'rust')).not.toThrow();
		} finally {
			rmSync(consumer, { recursive: true, force: true });
		}
	});
});

describe('a path a stamp records from the checkout', () => {
	it('is written with forward slashes on every host', () => {
		expect(posixRelative('C:\\repo', 'C:\\repo\\node_modules\\.cache\\semmetree\\native-build\\rust\\x.node', win32)).toBe('node_modules/.cache/semmetree/native-build/rust/x.node');
		expect(posixRelative('/repo', '/repo/node_modules/.cache/semmetree/native-build/rust/x.node', posix)).toBe('node_modules/.cache/semmetree/native-build/rust/x.node');
	});
});

describe('a stripped release binary', () => {
	it('records its unstripped copy beside its stamp, by path from the checkout and by hash', () => {
		const copy = unstrippedBinaryPath(root, 'rust', BINARY);
		write(relative(root, copy), 'binary v1 with its symbols');
		writeNativeBuildStamp(root, 'rust', 'release', BINARY, nativeBuildFingerprint(root, 'rust', current), copy);
		expect(nativeBuildStamp(root, 'rust', BINARY)?.unstripped).toEqual({ path: `node_modules/.cache/semmetree/native-build/rust/${BINARY}`, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
		expect(hostBinaryFreshnessFor(root, 'rust')).toEqual([expect.objectContaining({ stale: false, profile: 'release' })]);
	});

	it('records no copy for a build it does not strip', () => {
		expect(nativeBuildStamp(root, 'rust', BINARY)?.unstripped).toBeUndefined();
	});

	it('names the unstripped copy of a current release build', () => {
		const copy = unstrippedBinaryPath(root, 'rust', BINARY);
		write(relative(root, copy), 'binary v1 with its symbols');
		writeNativeBuildStamp(root, 'rust', 'release', BINARY, nativeBuildFingerprint(root, 'rust', current), copy);
		expect(unstrippedReleaseBinary(root, 'rust', BINARY)).toBe(copy);
	});

	it('names no copy for a build that kept none, a build that is not release, a copy that changed or a stale build', () => {
		expect(() => unstrippedReleaseBinary(root, 'rust', BINARY)).toThrow('built under the gate profile, not release');
		writeNativeBuildStamp(root, 'rust', 'release', BINARY, nativeBuildFingerprint(root, 'rust', current));
		expect(() => unstrippedReleaseBinary(root, 'rust', BINARY)).toThrow('its build kept no unstripped copy');
		const copy = unstrippedBinaryPath(root, 'rust', BINARY);
		write(relative(root, copy), 'binary v1 with its symbols');
		writeNativeBuildStamp(root, 'rust', 'release', BINARY, nativeBuildFingerprint(root, 'rust', current), copy);
		write(relative(root, copy), 'another build');
		expect(() => unstrippedReleaseBinary(root, 'rust', BINARY)).toThrow('is not the unstripped copy its build kept');
		write('rust/crates/semmetree-rust/src/lib.rs', 'pub fn changed() {}\n');
		expect(() => unstrippedReleaseBinary(root, 'rust', BINARY)).toThrow('changed since the build');
	});

	it('records the linker map its build wrote beside the copy, and names no copy once the map changed', () => {
		const copy = unstrippedBinaryPath(root, 'rust', BINARY);
		const map = linkerMapOf(copy);
		expect(map).toBe(`${copy}.map`);
		write(relative(root, copy), 'binary v1 with its symbols');
		write(relative(root, map), ' 0001:00000010       f 0000000180001010 f   x.o\n');
		writeNativeBuildStamp(root, 'rust', 'release', BINARY, nativeBuildFingerprint(root, 'rust', current), copy, map);
		expect(nativeBuildStamp(root, 'rust', BINARY)?.linkerMap).toEqual({ path: `node_modules/.cache/semmetree/native-build/rust/${BINARY}.map`, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
		expect(unstrippedReleaseBinary(root, 'rust', BINARY)).toBe(copy);
		write(relative(root, map), 'another map');
		expect(() => unstrippedReleaseBinary(root, 'rust', BINARY)).toThrow(`${BINARY}.map is not the linker map its build kept`);
	});

	it.runIf(process.platform === 'darwin')('finds the llvm tool the developer tools carry when the Rust toolchain has none', () => {
		const bin = join(outer, 'bin');
		mkdirSync(bin);
		writeFileSync(join(bin, 'rustc'), '#!/bin/sh\ncase "$1" in --print) echo /nonexistent;; -vV) echo "host: aarch64-apple-darwin";; esac\n', { mode: 0o755 });
		vi.stubEnv('PATH', `${bin}:${process.env.PATH}`);
		vi.stubEnv('LLVM_NM', '');
		try {
			expect(llvmTool('llvm-nm', root)).toBe(execFileSync('xcrun', ['--find', 'llvm-nm'], { encoding: 'utf8' }).trim());
		} finally {
			vi.unstubAllEnvs();
		}
	});

	it('strips with the llvm tool its variable names, when one is named', () => {
		vi.stubEnv('LLVM_STRIP', '/tools/llvm-strip');
		try {
			expect(llvmTool('llvm-strip', root)).toBe('/tools/llvm-strip');
		} finally {
			vi.unstubAllEnvs();
		}
	});
});
