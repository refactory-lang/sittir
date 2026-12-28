// Usage: BUILD_STORE_TREE=<tree> build-store.mts fetch <grammar> <profile> <scratch-dir> | pack <grammar> <profile>   (from a prepared tree's root, under its tsx)
//        BUILD_STORE_TREE=<tree> build-store.mts fetch-compiled <scratch-dir> | pack-compiled                       (from a checked-out tree's root)
//        build-store.mts upload <outbox> <tree>... | compiled-paths | ensure | prune <days> <kept-dir> | cap <count> <kept-dir> [--dry-run]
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
// space; any other run writes under ref-<head>-<tree>-<label>, its head being
// a pull request's head commit or else the run's own and its tree the one
// BUILD_STORE_TREE names, whose job built the bundle (writeScope,
// writableLabel). So no other run can put a build where master's trees
// restore from, and no tree's job can put one where another tree restores
// from. A tree fetches under its own scope first, then feature's and base's,
// never another candidate's, then master's (readScopes).
// A job that builds a tree holds no token that can write: pack puts a bundle
// in <outbox>/<tree>, the outbox being the directory BUILD_STORE_OUTBOX names,
// and a job that runs no tree's code uploads it (upload), taking each tree's
// bundles from <outbox>/<tree> for the trees it is told, and refusing the
// whole lot if any bundle lies outside its tree's scope. fetch reads a public
// release without a token, after the bundles an earlier job of this run
// packed, which <inbox>/<tree> holds for each tree that job built, the inbox
// being the directory BUILD_STORE_INBOX names; it exits 1 when nothing is
// stored under the label. upload puts the manifest last, since it marks the
// bundle complete. A label names what its bundle was built from, so a complete
// bundle is never written again, and of two runs that store one label at the
// same time the first to add the archive stores the bundle and the other waits
// for its manifest (storeBundle). Each fetched bundle leaves a directory named by its label
// in <scratch-dir>.
// prune deletes the assets older than <days> days whose label no directory in
// <kept-dir> names.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout } from 'node:timers/promises';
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

export interface ReadScope {
	readonly scope: string;
	readonly tree: string | null;
}

const TREE = /^[a-z][a-z0-9-]*$/;
const TRUSTED = ['feature', 'base'];
const isMasterPush = (context: StoreContext): boolean => context.eventName === 'push' && context.ref === 'refs/heads/master';
const headOf = (context: StoreContext): string | undefined => context.pullRequestHead ?? context.sha;

export function writeScope(context: StoreContext, tree: string | undefined): string {
	if (isMasterPush(context)) return '';
	const head = headOf(context);
	if (head === undefined) throw new Error('a bundle is stored only from a GitHub run, which names its head commit');
	if (tree === undefined || !TREE.test(tree)) throw new Error(`a bundle is stored under the tree that built it, which BUILD_STORE_TREE names, and ${tree ?? 'nothing'} names no tree`);
	return `ref-${head}-${tree}-`;
}

export function writableLabel(label: string, context: StoreContext, tree: string | undefined): string {
	const scope = writeScope(context, tree);
	if (!label.startsWith(scope)) throw new Error(`only a push to master writes master's bundles, and any other run writes under the scope of the tree that built them, ${scope}; ${tree}'s job may not write ${label}`);
	if (label.length === scope.length) throw new Error(`${label} names no bundle`);
	return label;
}

export function uploadable(outboxes: Readonly<Record<string, readonly string[]>>, context: StoreContext): { tree: string; label: string }[] {
	return Object.entries(outboxes).flatMap(([tree, files]) => {
		const halves = new Map<string, Set<string>>();
		for (const file of files) {
			const half = file.endsWith('.tar.gz') ? 'archive' : file.endsWith('.manifest.json') ? 'manifest' : undefined;
			if (half === undefined) throw new Error(`${file} is no bundle`);
			const label = writableLabel(labelOf(file), context, tree);
			halves.set(label, (halves.get(label) ?? new Set()).add(half));
		}
		for (const [label, has] of halves) for (const half of ['archive', 'manifest']) if (!has.has(half)) throw new Error(`${label} lacks its ${half}`);
		return [...halves.keys()].sort().map((label) => ({ tree, label }));
	});
}

export interface BundleStore {
	has(name: string): Promise<boolean>;
	add(name: string): void;
	replace(name: string): void;
	wait(ms: number): Promise<unknown>;
}

const WAIT_STEP_MS = 10_000;
const WAIT_STEPS = 18;

export async function storeBundle(label: string, store: BundleStore): Promise<'stored' | 'already stored' | 'stored by another run'> {
	const archive = `${label}.tar.gz`;
	const manifest = `${label}.manifest.json`;
	if ((await store.has(manifest)) && (await store.has(archive))) return 'already stored';
	try {
		store.add(archive);
	} catch (err) {
		console.log(`${archive} was not added, waiting for another run to complete it: ${err instanceof Error ? err.message : err}`);
		for (let step = 0; step < WAIT_STEPS; step++) {
			await store.wait(WAIT_STEP_MS);
			if (await store.has(manifest)) return 'stored by another run';
		}
		store.replace(archive);
	}
	store.replace(manifest);
	return 'stored';
}

export function readScopes(context: StoreContext, tree: string | undefined): ReadScope[] {
	if (isMasterPush(context) || headOf(context) === undefined) return [{ scope: '', tree: null }];
	const trees = [...new Set([tree, ...TRUSTED])];
	return [...trees.map((each) => ({ scope: writeScope(context, each), tree: each ?? null })), { scope: '', tree: null }];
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
const USAGE = 'usage: build-store.mts fetch <grammar> <profile> <scratch-dir> | pack <grammar> <profile> | fetch-compiled <scratch-dir> | pack-compiled | upload <outbox> <tree>... | compiled-paths | ensure | prune <days> <kept-dir> | cap <count> <kept-dir> [--dry-run]';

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

async function assetResponse(name: string, method: 'GET' | 'HEAD'): Promise<Response | undefined> {
	const repository = process.env.GITHUB_REPOSITORY;
	if (!repository) throw new Error('the build store is read in a GitHub run, which names its repository (GITHUB_REPOSITORY)');
	const response = await fetch(`https://github.com/${repository}/releases/download/${RELEASE}/${name}`, { method });
	if (response.status === 404) return undefined;
	if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
	return response;
}

async function downloaded(name: string, directory: string): Promise<boolean> {
	const response = await assetResponse(name, 'GET');
	if (response === undefined) return false;
	if (!response.body) throw new Error(`${name}: an empty response`);
	await pipeline(Readable.fromWeb(response.body), createWriteStream(join(directory, name)));
	return true;
}

function copiedFromInbox(read: ReadScope, scoped: string, directory: string): boolean {
	const inbox = process.env.BUILD_STORE_INBOX;
	if (!inbox || read.tree === null || !existsSync(join(inbox, read.tree, `${scoped}.manifest.json`))) return false;
	for (const name of [`${scoped}.manifest.json`, `${scoped}.tar.gz`]) copyFileSync(join(inbox, read.tree, name), join(directory, name));
	return true;
}

async function fetchedAs(label: string, scratch: string, stamp: object, context: StoreContext): Promise<string | undefined> {
	for (const read of readScopes(context, process.env.BUILD_STORE_TREE)) {
		const scoped = read.scope + label;
		const directory = scratchFor(scratch, label);
		if (!copiedFromInbox(read, scoped, directory)) {
			if (!(await downloaded(`${scoped}.manifest.json`, directory))) continue;
			if (!(await downloaded(`${scoped}.tar.gz`, directory))) throw new Error(`${scoped} has a manifest but no archive`);
		}
		restore({ directory, required: [scoped], root, stamp });
		return scoped;
	}
	return undefined;
}

function packedAs(label: string, stamp: object, paths: string[], context: StoreContext): string {
	const outbox = process.env.BUILD_STORE_OUTBOX;
	const tree = process.env.BUILD_STORE_TREE;
	if (!outbox) throw new Error('pack writes into the outbox BUILD_STORE_OUTBOX names');
	if (tree === undefined || !TREE.test(tree)) throw new Error('pack writes under the tree BUILD_STORE_TREE names');
	const scoped = writableLabel(writeScope(context, tree) + label, context, tree);
	mkdirSync(join(outbox, tree), { recursive: true });
	pack({ directory: join(outbox, tree), label: scoped, paths, root, stamp });
	return scoped;
}

async function addon(grammar: string, profile: string, built: boolean) {
	const fromTree = (path: string) => import(pathToFileURL(join(root, path)).href);
	const freshness = await fromTree('packages/codegen/src/scripts/native-binary-freshness.ts');
	const { nativeBindingDir } = await fromTree('packages/codegen/src/grammars.ts');
	const recorded = built ? freshness.nativeBuildStamp(root, grammar) : undefined;
	if (built && recorded?.profile !== profile) throw new Error(`${grammar}: no ${profile} build stamp to store`);
	const fingerprint = recorded ? { toolchain: recorded.toolchain, config: recorded.config, inputs: recorded.inputs } : freshness.nativeBuildFingerprint(root, grammar);
	const label = `${grammar}-${profile}-${process.platform}-${process.arch}-${sha256(JSON.stringify({ profile, ...fingerprint })).slice(0, 32)}`;
	const stamps = relative(root, dirname(freshness.unstrippedBinaryPath(root, grammar, freshness.hostBinaryName(grammar))));
	return { freshness, label, stamp: { label, abi: process.versions.modules }, paths: [relative(root, nativeBindingDir(grammar)), stamps] };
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
		const restored = await fetchedAs(label, scratch, stamp, context);
		if (restored === undefined) {
			console.log(`${grammar}: nothing stored as ${label}`);
			process.exit(1);
		}
		const { fresh, reason } = freshness.nativeBuildFreshness(root, grammar, profile);
		if (!fresh) throw new Error(`${grammar}: the stored addon ${restored} is not fresh in this tree: ${reason}`);
		console.log(`${grammar}: restored ${restored}`);
	} else if (action === 'pack') {
		const [grammar, profile] = args;
		const { label, stamp, paths } = await addon(grammar, profile, true);
		console.log(`${grammar}: packed ${packedAs(label, stamp, paths, context)}`);
	} else if (action === 'fetch-compiled') {
		const [scratch] = args;
		const label = compiledLabel();
		const restored = await fetchedAs(label, scratch, { label }, context);
		if (restored === undefined) {
			console.log(`compiled packages: nothing stored as ${label}`);
			process.exit(1);
		}
		console.log(`compiled packages: restored ${restored}`);
	} else if (action === 'pack-compiled') {
		const label = compiledLabel();
		console.log(`compiled packages: packed ${packedAs(label, { label }, compiledPaths(), context)}`);
	} else if (action === 'upload') {
		const [outbox, ...trees] = args;
		if (outbox === undefined || !trees.length) throw new Error(USAGE);
		const bundles = uploadable(Object.fromEntries(trees.map((tree) => [tree, existsSync(join(outbox, tree)) ? readdirSync(join(outbox, tree)) : []])), context);
		if (!bundles.length) console.log('nothing to store');
		for (const { tree, label } of bundles) {
			const upload = (name: string, ...flags: string[]) => void gh(['release', 'upload', RELEASE, ...repo, join(outbox, tree, name), ...flags]);
			const outcome = await storeBundle(label, {
				has: async (name) => (await assetResponse(name, 'HEAD')) !== undefined,
				add: (name) => upload(name),
				replace: (name) => upload(name, '--clobber'),
				wait: setTimeout
			});
			console.log(`${outcome}: ${label}`);
		}
	} else if (action === 'compiled-paths') {
		console.log(compiledPaths().join('\n'));
	} else if (action === 'ensure') {
		try {
			gh(['release', 'view', RELEASE, ...repo]);
		} catch {
			const notes = 'Builds for the paired-refs, probe and corpus-reference benchmarks: release addons and compiled packages, one bundle per label of what it was built from. Written by benchmark-builds.yml and by the benchmarks that build. Not a product release.';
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
