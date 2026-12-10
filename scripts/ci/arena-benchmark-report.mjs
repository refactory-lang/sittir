import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cpu } from './arena-benchmark-cpu.mjs';

const IDLE = 'docs/superpowers/probes/2026-10-01-shared-arena/timing/idle.sh';
const sha = (value) => createHash('sha256').update(value).digest('hex');
const command = (name, args) => execFileSync(name, args, { encoding: 'utf8' }).trim();
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
};

function filesUnder(directory) {
	if (!existsSync(directory)) return [];
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		return entry.isDirectory() ? filesUnder(path) : entry.isFile() ? [path] : [];
	});
}

function section(paths) {
	const hashes = Object.fromEntries([...new Set(paths)].sort().map((path) => [path, sha(readFileSync(path))]));
	return {
		files: Object.keys(hashes).length,
		sha256: sha(
			Object.entries(hashes)
				.map(([path, hash]) => `${path}\0${hash}\n`)
				.join('')
		),
		hashes
	};
}

export function capture(built = []) {
	const host = cpu();
	const grammars = built.length
		? built
		: command('pnpm', ['exec', 'tsx', 'packages/tools/src/scripts/list-grammars.ts', 'stable']).split(/\s+/);
	const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
	const source = tracked.filter(
		(path) =>
			/^(packages|rust|scripts)\//.test(path) ||
			path === IDLE ||
			path === 'Cargo.lock' ||
			(!path.includes('/') && /\.(json|ya?ml|toml|[cm]?ts|[cm]?js)$/.test(path))
	);
	const compiled = readdirSync('packages').flatMap((name) => ['dist', 'build'].flatMap((output) => filesUnder(`packages/${name}/${output}`)));
	const native = grammars.flatMap((name) => {
		const binaries = filesUnder(`packages/${name}/native`).filter((path) => path.endsWith('.node'));
		assert.equal(binaries.length, 1, `one host addon required for ${name}`);
		return [...binaries, `packages/${name}/.sittir/parser.wasm`, `packages/${name}/.sittir/upstream.wasm`];
	});
	const release = readFileSync('Cargo.toml', 'utf8')
		.split(/(?=^\[)/m)
		.find((part) => part.startsWith('[profile.release]'));
	assert(release, 'workspace release profile missing');
	return {
		commit: command('git', ['rev-parse', 'HEAD']),
		grammars,
		at: new Date().toISOString(),
		node: process.version,
		v8: process.versions.v8,
		rust: command('rustc', ['-Vv']),
		pnpm: command('pnpm', ['--version']),
		machine: {
			platform: process.platform,
			arch: process.arch,
			release: os.release(),
			cpu: host.model,
			cores: os.cpus().length,
			memory: os.totalmem(),
			caches: host.caches
		},
		runner: {
			os: process.env.RUNNER_OS,
			arch: process.env.RUNNER_ARCH,
			image: process.env.ImageOS,
			imageVersion: process.env.ImageVersion,
			run: process.env.GITHUB_RUN_ID,
			attempt: process.env.GITHUB_RUN_ATTEMPT
		},
		releaseProfile: {
			text: release,
			sha256: sha(release),
			rustflags: process.env.RUSTFLAGS ?? null,
			encodedRustflags: process.env.CARGO_ENCODED_RUSTFLAGS ?? null
		},
		digestEncoding: 'sha256 of sorted path, NUL, file sha256, newline',
		sections: { runtimeSource: section(source), compiledRuntime: section(compiled), nativeAndWasm: section(native) },
		workingTreeDiffSha256: sha(execFileSync('git', ['diff', '--binary', 'HEAD', '--']))
	};
}

export function verify(before, after) {
	assert.equal(before.commit, after.commit, 'commit changed during measurement');
	assert.deepEqual(before.sections, after.sections, 'runtime inputs changed during measurement');
	assert.equal(before.workingTreeDiffSha256, after.workingTreeDiffSha256, 'working tree changed during measurement');
}

function main() {
	const [action, first, ...rest] = process.argv.slice(2);
	if (action === 'capture') writeJson(first, capture(rest));
	else if (action === 'verify') verify(readJson(first), readJson(rest[0]));
	else throw new Error('usage: arena-benchmark-report.mjs capture <json> [<grammar>...] | verify <before> <after>');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
