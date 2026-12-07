// Usage: build-store.mts fetch|store <grammar> <profile> <scratch-dir>   (from a prepared tree's root, under its tsx)
//        build-store.mts fetch-compiled|store-compiled <scratch-dir>    (from a checked-out tree's root)
//        build-store.mts compiled-paths | ensure | prune <days> <kept-dir> | cap <count> <kept-dir> [--dry-run]
// Builds kept as assets of the RELEASE prerelease, so a tree whose build was
// made before restores it instead of making it. Each is one bundle
// (arena-benchmark-runtime.mjs) whose label names what it was built from:
// - a release addon: its grammar, profile, platform and the tree's native
//   build fingerprint (native-binary-freshness.ts), the toolchain, build
//   configuration and native inputs its build stamp records (store reads them
//   from the stamp the build wrote). A restored addon is held to the tree's
//   own freshness check.
// - the compiled packages (compiled-paths): platform, node and git's content
//   hash of packages/ and of the repository's root files, which are all the
//   packages' build reads.
// So a commit that changes neither names the same bundles as its parent.
// Only a push to master writes a label as it is, which is master's label
// space; any other run writes under ref-<head>-<label>, its head being a pull
// request's head commit or else the run's own (writeScope, writableLabel), so
// no other run can put a build where master's trees restore from. A run
// fetches under its own head first, then master's (readScopes).
// fetch exits 1 when nothing is stored under the label; store uploads the
// manifest last, since it marks the bundle complete. Each fetched or stored
// bundle leaves a directory named by its label in <scratch-dir>. prune deletes
// the assets older than <days> days whose label no directory in <kept-dir>
// names.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pack, restore } from '../arena-benchmark-runtime.mjs';

const RELEASE = 'benchmark-builds';
const COMPILED = ['dist', 'build', 'tsconfig.build.tsbuildinfo'];
const repo = process.env.GITHUB_REPOSITORY ? ['--repo', process.env.GITHUB_REPOSITORY] : [];
const gh = (args: string[]): string => execFileSync('gh', args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
const git = (args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const root = process.cwd();

export interface StoreContext {
	readonly eventName: string | undefined;
	readonly ref: string | undefined;
	readonly sha: string | undefined;
	readonly pullRequestHead: string | undefined;
}

export function contextOf(env: NodeJS.ProcessEnv): StoreContext {
	const event = env.GITHUB_EVENT_PATH && existsSync(env.GITHUB_EVENT_PATH) ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) : {};
	return { eventName: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF, sha: env.GITHUB_SHA, pullRequestHead: event.pull_request?.head?.sha };
}

const isMasterPush = (context: StoreContext): boolean => context.eventName === 'push' && context.ref === 'refs/heads/master';
const headOf = (context: StoreContext): string | undefined => context.pullRequestHead ?? context.sha;

export function writeScope(context: StoreContext): string {
	if (isMasterPush(context)) return '';
	const head = headOf(context);
	if (head === undefined) throw new Error('a bundle is stored only from a GitHub run, which names its head commit');
	return `ref-${head}-`;
}

export function writableLabel(label: string, context: StoreContext): string {
	if (!isMasterPush(context) && !label.startsWith('ref-')) throw new Error(`only a push to master writes master's bundles; this run may not write ${label}`);
	return label;
}

export function readScopes(context: StoreContext): string[] {
	const head = headOf(context);
	return isMasterPush(context) || head === undefined ? [''] : [`ref-${head}-`, ''];
}

function scratchFor(scratch: string, label: string): string {
	const directory = join(scratch, label);
	rmSync(directory, { recursive: true, force: true });
	mkdirSync(directory, { recursive: true });
	return directory;
}

function releaseAssets(): { asset: string; name: string; created: string }[] {
	const id = gh(['api', `repos/${process.env.GITHUB_REPOSITORY}/releases/tags/${RELEASE}`, '--jq', '.id']).trim();
	const rows = gh(['api', '--paginate', `repos/${process.env.GITHUB_REPOSITORY}/releases/${id}/assets?per_page=100`, '--jq', '.[] | [.id, .name, .created_at] | @tsv']);
	return rows.split('\n').filter(Boolean).map((line) => {
		const [asset, name, created] = line.split('\t');
		return { asset, name, created };
	});
}

const labelOf = (name: string): string => name.replace(/\.(tar\.gz|manifest\.json)$/, '');
const kindOf = (label: string): string => label.replace(/-[0-9a-f]{32}$/, '');
const USAGE = 'usage: build-store.mts fetch|store <grammar> <profile> <scratch-dir> | fetch-compiled|store-compiled <scratch-dir> | compiled-paths | ensure | prune <days> <kept-dir> | cap <count> <kept-dir> [--dry-run]';

function wholeArgument(value: string | undefined): number {
	const number = Number(value);
	if (!/^\d+$/.test(value ?? '') || !Number.isSafeInteger(number)) throw new Error(USAGE);
	return number;
}

function deleteAsset(asset: string, name: string): void {
	try {
		gh(['api', '-X', 'DELETE', `repos/${process.env.GITHUB_REPOSITORY}/releases/assets/${asset}`]);
	} catch (err) {
		const stderr = err instanceof Error && 'stderr' in err ? String(err.stderr) : '';
		if (!stderr.includes('HTTP 404')) throw err;
		console.log(`already deleted ${name}`);
		return;
	}
	console.log(`pruned ${name}`);
}

function fetchedAs(label: string, scratch: string, stamp: object, context: StoreContext): string | undefined {
	for (const scope of readScopes(context)) {
		const scoped = scope + label;
		const directory = scratchFor(scratch, label);
		try {
			gh(['release', 'download', RELEASE, ...repo, '--dir', directory, '--pattern', `${scoped}.manifest.json`]);
		} catch {
			continue;
		}
		gh(['release', 'download', RELEASE, ...repo, '--dir', directory, '--pattern', `${scoped}.tar.gz`]);
		restore({ directory, required: [scoped], root, stamp });
		return scoped;
	}
	return undefined;
}

function storedAs(label: string, scratch: string, stamp: object, paths: string[], context: StoreContext): string {
	const scoped = writableLabel(writeScope(context) + label, context);
	const directory = scratchFor(scratch, label);
	pack({ directory, label: scoped, paths, root, stamp });
	gh(['release', 'upload', RELEASE, ...repo, join(directory, `${scoped}.tar.gz`), '--clobber']);
	gh(['release', 'upload', RELEASE, ...repo, join(directory, `${scoped}.manifest.json`), '--clobber']);
	return scoped;
}

async function addon(grammar: string, profile: string, built: boolean) {
	const fromTree = (path: string) => import(pathToFileURL(join(root, path)).href);
	const freshness = await fromTree('packages/codegen/src/scripts/native-binary-freshness.ts');
	const { nativeBindingRelDir } = await fromTree('packages/codegen/src/grammars.ts');
	const recorded = built ? freshness.nativeBuildStamp(root, grammar) : undefined;
	if (built && recorded?.profile !== profile) throw new Error(`${grammar}: no ${profile} build stamp to store`);
	const fingerprint = recorded ? { toolchain: recorded.toolchain, config: recorded.config, inputs: recorded.inputs } : freshness.nativeBuildFingerprint(root, grammar);
	const label = `${grammar}-${profile}-${process.platform}-${process.arch}-${sha256(JSON.stringify({ profile, ...fingerprint })).slice(0, 32)}`;
	const stamps = relative(root, dirname(freshness.unstrippedBinaryPath(root, grammar, freshness.hostBinaryName(grammar))));
	return { freshness, label, stamp: { label, abi: process.versions.modules }, paths: [nativeBindingRelDir(grammar), stamps] };
}

function compiledPaths(): string[] {
	return readdirSync(join(root, 'packages'))
		.sort()
		.flatMap((name) => COMPILED.map((output) => `packages/${name}/${output}`))
		.filter((path) => existsSync(join(root, path)));
}

function compiledLabel(): string {
	const rootFiles = git(['ls-tree', 'HEAD'])
		.split('\n')
		.filter((line) => line.split(/\s+/)[1] === 'blob')
		.join('\n');
	const sources = sha256(`${git(['rev-parse', 'HEAD:packages'])}\n${rootFiles}`);
	return `compiled-${process.platform}-${process.arch}-node${process.version.slice(1).replaceAll('.', '-')}-${sources.slice(0, 32)}`;
}

async function main(action: string | undefined, args: string[]): Promise<void> {
	const context = contextOf(process.env);
	if (action === 'fetch') {
		const [grammar, profile, scratch] = args;
		const { freshness, label, stamp } = await addon(grammar, profile, false);
		const restored = fetchedAs(label, scratch, stamp, context);
		if (restored === undefined) {
			console.log(`${grammar}: nothing stored as ${label}`);
			process.exit(1);
		}
		const { fresh, reason } = freshness.nativeBuildFreshness(root, grammar, profile);
		if (!fresh) throw new Error(`${grammar}: the stored addon ${restored} is not fresh in this tree: ${reason}`);
		console.log(`${grammar}: restored ${restored}`);
	} else if (action === 'store') {
		const [grammar, profile, scratch] = args;
		const { label, stamp, paths } = await addon(grammar, profile, true);
		console.log(`${grammar}: stored ${storedAs(label, scratch, stamp, paths, context)}`);
	} else if (action === 'fetch-compiled') {
		const [scratch] = args;
		const label = compiledLabel();
		const restored = fetchedAs(label, scratch, { label }, context);
		if (restored === undefined) {
			console.log(`compiled packages: nothing stored as ${label}`);
			process.exit(1);
		}
		console.log(`compiled packages: restored ${restored}`);
	} else if (action === 'store-compiled') {
		const [scratch] = args;
		const label = compiledLabel();
		console.log(`compiled packages: stored ${storedAs(label, scratch, { label }, compiledPaths(), context)}`);
	} else if (action === 'compiled-paths') {
		console.log(compiledPaths().join('\n'));
	} else if (action === 'ensure') {
		try {
			gh(['release', 'view', RELEASE, ...repo]);
		} catch {
			const notes = 'Builds for the paired-refs, probe and oxc-reference benchmarks: release addons and compiled packages, one bundle per label of what it was built from. Written by benchmark-builds.yml and by the benchmarks that build. Not a product release.';
			gh(['release', 'create', RELEASE, ...repo, '--prerelease', '--title', 'Benchmark builds', '--notes', notes]);
		}
	} else if (action === 'prune') {
		const [days, kept] = args;
		const window = wholeArgument(days);
		const keep = new Set(existsSync(kept) ? readdirSync(kept) : []);
		const cutoff = Date.now() - window * 86_400_000;
		for (const { asset, name, created } of releaseAssets()) {
			if (keep.has(labelOf(name)) || Date.parse(created) >= cutoff) continue;
			deleteAsset(asset, name);
		}
	} else if (action === 'cap') {
		const [count, kept, mode] = args;
		const perKind = wholeArgument(count);
		if (args.length > 3 || (mode !== undefined && mode !== '--dry-run')) throw new Error(USAGE);
		const keep = new Set(existsSync(kept) ? readdirSync(kept) : []);
		const rows = releaseAssets();
		const newest = new Map<string, number>();
		for (const { name, created } of rows) {
			const label = labelOf(name);
			newest.set(label, Math.max(newest.get(label) ?? 0, Date.parse(created)));
		}
		const kinds = new Map<string, string[]>();
		for (const label of newest.keys()) {
			kinds.set(kindOf(label), [...(kinds.get(kindOf(label)) ?? []), label]);
		}
		const drop = new Set<string>();
		for (const labels of kinds.values()) {
			labels.sort((a, b) => (newest.get(b) ?? 0) - (newest.get(a) ?? 0));
			for (const label of labels.slice(perKind)) if (!keep.has(label)) drop.add(label);
		}
		for (const { asset, name } of rows) {
			if (!drop.has(labelOf(name))) continue;
			if (mode === '--dry-run') console.log(`would prune ${name}`);
			else deleteAsset(asset, name);
		}
	} else {
		throw new Error(USAGE);
	}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv[2], process.argv.slice(3));
