import assert from 'node:assert/strict';
import test from 'node:test';
import { agedAssets, deleteAssets, labelsOverCap, loneHalves, readScopes, storeBundle, storeBundles, StoreFull, uploadable, writableLabel, writeScope, type BundleStore, type StoreContext } from './build-store.mts';

const LABEL = 'rust-release-linux-arm64-0123456789abcdef0123456789abcdef';
const masterPush: StoreContext = { eventName: 'push', ref: 'refs/heads/master', sha: 'a'.repeat(40), pullRequestHead: undefined };
const pullRequest: StoreContext = { eventName: 'pull_request', ref: 'refs/pull/7/merge', sha: 'b'.repeat(40), pullRequestHead: 'c'.repeat(40) };
const dispatch: StoreContext = { eventName: 'workflow_dispatch', ref: 'refs/heads/feat/x', sha: 'd'.repeat(40), pullRequestHead: undefined };
const local: StoreContext = { eventName: undefined, ref: undefined, sha: undefined, pullRequestHead: undefined };
const scope = (tree: string, head = 'd') => `ref-${head.repeat(40)}-${tree}-`;
const bundle = (label: string) => [`${label}.tar.gz`, `${label}.manifest.json`];

test("only a push to master writes master's label space", () => {
	assert.equal(writeScope(masterPush, 'master'), '');
	assert.equal(writableLabel(LABEL, masterPush, 'master'), LABEL);
	for (const run of [pullRequest, dispatch, { ...masterPush, eventName: 'workflow_dispatch' }, { ...dispatch, ref: 'refs/heads/master' }])
		assert.throws(() => writableLabel(LABEL, run, 'feature'), /only a push to master writes master's bundles/);
});

test("any other run writes under its head and the tree that built the bundle: a pull request's head, else the run's commit", () => {
	assert.equal(writeScope(pullRequest, 'feature'), scope('feature', 'c'));
	assert.equal(writeScope(dispatch, 'candidate-2'), scope('candidate-2'));
	assert.equal(writableLabel(scope('feature', 'c') + LABEL, pullRequest, 'feature'), `${scope('feature', 'c')}${LABEL}`);
	assert.throws(() => writeScope(local, 'feature'), /stored only from a GitHub run/);
	assert.throws(() => writeScope(dispatch, undefined), /under the tree that built it/);
	assert.throws(() => writeScope(dispatch, '../feature'), /under the tree that built it/);
});

test("a tree reads its own scope first, then feature's and base's, never another candidate's, then master's", () => {
	const read = (context: StoreContext, tree: string) => readScopes(context, tree).map((entry) => [entry.scope, entry.tree]);
	assert.deepEqual(read(dispatch, 'candidate'), [
		[scope('candidate'), 'candidate'],
		[scope('feature'), 'feature'],
		[scope('base'), 'base'],
		['', null]
	]);
	assert.deepEqual(read(dispatch, 'feature'), [
		[scope('feature'), 'feature'],
		[scope('base'), 'base'],
		['', null]
	]);
	assert.deepEqual(read(masterPush, 'master'), [['', null]]);
	assert.deepEqual(read(local, 'feature'), [['', null]]);
});

test("a tree writes under its own scope alone, not another tree's or another head's", () => {
	assert.throws(() => writableLabel(scope('feature') + LABEL, dispatch, 'candidate'), /may not write/);
	assert.throws(() => writableLabel(scope('candidate', 'e') + LABEL, dispatch, 'candidate'), /may not write/);
	assert.throws(() => writableLabel(scope('candidate'), dispatch, 'candidate'), /names no bundle/);
});

test("the store uploads every tree's bundles under that tree's scope, each as its archive and its manifest", () => {
	const compiled = `${scope('candidate')}compiled-linux-arm64-node26-12-0-${'f'.repeat(32)}`;
	assert.deepEqual(uploadable({ candidate: [...bundle(scope('candidate') + LABEL), ...bundle(compiled)], feature: bundle(scope('feature') + LABEL) }, dispatch), [
		{ tree: 'candidate', label: compiled },
		{ tree: 'candidate', label: scope('candidate') + LABEL },
		{ tree: 'feature', label: scope('feature') + LABEL }
	]);
	assert.deepEqual(uploadable({ feature: [] }, dispatch), []);
});

class Release implements BundleStore {
	readonly assets = new Map<string, string>();
	readonly run: string;
	waits = 0;
	fail: (name: string) => void = () => undefined;
	onWait: () => void = () => undefined;
	constructor(run: string, assets: Readonly<Record<string, string>> = {}) {
		this.run = run;
		for (const [name, by] of Object.entries(assets)) this.assets.set(name, by);
	}
	async has(name: string) {
		return this.assets.has(name);
	}
	add(name: string) {
		this.fail(name);
		if (this.assets.has(name)) throw new Error('already exists');
		this.assets.set(name, this.run);
	}
	async wait() {
		this.waits++;
		this.onWait();
	}
}
const [archive, manifest] = bundle(LABEL);
const held = (release: Release) => Object.fromEntries(release.assets);

test('a bundle nothing has stored is stored, and one whose manifest is there is left as it is', async () => {
	const release = new Release('mine');
	assert.equal(await storeBundle(LABEL, release), 'stored');
	assert.deepEqual(held(release), { [archive]: 'mine', [manifest]: 'mine' });
	for (const before of [{ [archive]: 'other', [manifest]: 'other' }, { [manifest]: 'other' }]) {
		const later = new Release('mine', before);
		assert.equal(await storeBundle(LABEL, later), 'already stored');
		assert.deepEqual(held(later), before);
	}
});

test('a bundle whose archive another run has added is left to that run, whether or not its manifest comes', async () => {
	const release = new Release('mine', { [archive]: 'other' });
	assert.equal(await storeBundle(LABEL, release), 'left to another run');
	assert.deepEqual(held(release), { [archive]: 'other' });
	assert.equal(release.waits, 0);
});

test("an upload that fails while another run's archive is on its way waits until that shows", async () => {
	const release = new Release('mine');
	release.fail = () => {
		throw new Error('HTTP 404');
	};
	release.onWait = () => {
		if (release.waits === 3) release.assets.set(archive, 'other');
	};
	assert.equal(await storeBundle(LABEL, release), 'left to another run');
	assert.deepEqual(held(release), { [archive]: 'other' });
});

test('an upload that fails with no other run storing the bundle fails the run', async () => {
	for (const failing of [archive, manifest]) {
		const release = new Release('mine');
		release.fail = (name) => {
			if (name === failing) throw new Error('HTTP 403');
		};
		await assert.rejects(storeBundle(LABEL, release), /HTTP 403/);
	}
});

test('a half without its other half is dropped once it is a day old, and no whole bundle is', () => {
	const old = '2026-01-01T00:00:00Z';
	const fresh = '2026-01-03T00:00:00Z';
	const row = (name: string, created: string) => ({ name, created });
	const rows = [row('a.tar.gz', old), row('b.manifest.json', old), row('c.tar.gz', fresh), row('d.tar.gz', old), row('d.manifest.json', fresh)];
	assert.deepEqual(loneHalves(rows, Date.parse('2026-01-02T00:00:00Z')).map(({ name }) => name), ['a.tar.gz', 'b.manifest.json']);
});

const hash = (i: number) => i.toString(16).padStart(32, '0');
const compiledAs = (i: number) => `compiled-linux-arm64-node26-12-0-${hash(i)}`;
const addonAs = (i: number, grammar = 'typescript', profile = 'release') => `${grammar}-${profile}-linux-arm64-${hash(i)}`;
const stored = (labels: readonly string[]) => labels.flatMap((label, i) => bundle(label).map((name) => ({ name, created: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() })));

test('the cap counts the bundles of every branch head and tree together, and keeps the newest of each kind', () => {
	const branches = [scope('feature', '1') + addonAs(1), scope('candidate-2', '2') + addonAs(2), scope('before', '3') + addonAs(3), scope('feature', '4') + compiledAs(4)];
	assert.deepEqual([...labelsOverCap(stored(branches), 2, new Set())], [branches[0]]);
	assert.deepEqual([...labelsOverCap(stored(branches), 1, new Set())].sort(), branches.slice(0, 2).sort());
});

test("the cap counts master's bundles apart from every branch's, each grammar, each profile and the compiled packages apart", () => {
	const branches = [5, 6, 7].map((i) => scope('feature', String(i)) + addonAs(i));
	assert.deepEqual([...labelsOverCap(stored([addonAs(1), ...branches]), 1, new Set())].sort(), branches.slice(0, 2).sort());
	assert.deepEqual([...labelsOverCap(stored([addonAs(1), addonAs(2, 'rust'), addonAs(3, 'rust', 'gate'), compiledAs(4)]), 1, new Set())], []);
	assert.deepEqual([...labelsOverCap(stored([addonAs(1), addonAs(2), addonAs(3)]), 1, new Set([addonAs(1)]))], [addonAs(2)]);
});

test('a full store ends the upload with a warning, at once and without failing the run', async () => {
	const release = new Release('mine');
	release.fail = (name) => {
		if (name.startsWith('b')) throw new StoreFull(name);
	};
	const said: string[] = [];
	await storeBundles([{ label: 'a' }, { label: 'b' }, { label: 'c' }], () => release, (line) => said.push(line));
	assert.deepEqual(said, ['stored: a', '::warning::the build store is full, so 2 of 3 bundles are not stored; the next push to master makes room']);
	assert.deepEqual(Object.keys(held(release)), ['a.tar.gz', 'a.manifest.json']);
	assert.equal(release.waits, 0);
});

test("the store refuses the whole lot for one bundle outside its tree's scope, a lone half or a stray file", () => {
	const feature = bundle(scope('feature') + LABEL);
	const refused = (candidate: string[]) => () => uploadable({ feature, candidate }, dispatch);
	assert.throws(refused(bundle(scope('feature') + LABEL)), /candidate's job may not write/);
	assert.throws(refused(bundle(LABEL)), /only a push to master writes master's bundles/);
	assert.throws(refused(bundle(scope('candidate', 'e') + LABEL)), /may not write/);
	assert.throws(refused([`${scope('candidate')}${LABEL}.tar.gz`]), /lacks its manifest/);
	assert.throws(refused([`${scope('candidate')}${LABEL}.manifest.json`]), /lacks its archive/);
	assert.throws(refused([...bundle(scope('candidate') + LABEL), 'notes.txt']), /notes.txt is no bundle/);
});

const named = (...names: string[]) => names.map((name) => ({ asset: name, name }));
const failed = (stderr: string) => Object.assign(new Error('gh failed'), { stderr });
const cleaned = async (assets: ReturnType<typeof named>, fails: (asset: string, tried: number) => string | undefined) => {
	const tried: string[] = [];
	const said: string[] = [];
	let waits = 0;
	await deleteAssets(
		assets,
		{
			remove: (asset) => {
				tried.push(asset);
				const stderr = fails(asset, tried.filter((each) => each === asset).length);
				if (stderr !== undefined) throw failed(stderr);
			},
			wait: async () => void waits++
		},
		(line) => said.push(line)
	);
	return { tried, said, waits };
};

test('a delete whose answer cannot be read is tried again, and a file gone by then counts as pruned', async () => {
	const run = await cleaned(named('a', 'b'), (asset, tried) => (asset !== 'a' ? undefined : tried === 1 ? 'unexpected end of JSON input' : 'gh: Not Found (HTTP 404)'));
	assert.deepEqual(run, { tried: ['a', 'a', 'b'], said: ['pruned a', 'pruned b'], waits: 1 });
});

test('a file another run deleted is said to be gone, with no second try', async () => {
	const run = await cleaned(named('a'), () => 'gh: Not Found (HTTP 404)');
	assert.deepEqual(run, { tried: ['a'], said: ['already deleted a'], waits: 0 });
});

test('a file that three tries cannot delete is left with a warning, and the cleaning goes on', async () => {
	const run = await cleaned(named('a', 'b'), (asset) => (asset === 'a' ? 'gh: Server Error (HTTP 502)' : undefined));
	assert.deepEqual(run, { tried: ['a', 'a', 'a', 'b'], said: ['::warning::could not delete a: gh: Server Error (HTTP 502)', 'pruned b'], waits: 2 });
});

test('a cleaning that can delete nothing fails, and one with nothing to delete does not', async () => {
	await assert.rejects(cleaned(named('a', 'b'), () => 'gh: Forbidden (HTTP 403)'), /none of 2 files could be deleted/);
	assert.deepEqual((await cleaned([], () => undefined)).said, []);
});

const bundled = (...labels: string[]) => named(...labels.flatMap(bundle));

test("a bundle's manifest goes first, and its archive stays while the manifest cannot be deleted", async () => {
	const run = await cleaned(bundled('a', 'b'), (asset) => (asset === 'a.manifest.json' ? 'gh: Server Error (HTTP 502)' : undefined));
	assert.deepEqual(run.tried, ['a.manifest.json', 'a.manifest.json', 'a.manifest.json', 'b.manifest.json', 'b.tar.gz']);
});

test('a cleaning gives up once it has left five files, however many it deleted between them', async () => {
	const run = await cleaned(named('b', 'ok1', 'c', 'ok2', 'd', 'e', 'f', 'g'), (asset) => (asset.startsWith('ok') ? undefined : 'gh: Server Error (HTTP 502)'));
	assert.deepEqual(run.tried.filter((asset, at) => run.tried.indexOf(asset) === at), ['b', 'ok1', 'c', 'ok2', 'd', 'e', 'f']);
	assert.equal(run.said.at(-1), '::warning::gave up: 5 files could not be deleted');
	await assert.rejects(cleaned(named('b', 'c', 'd', 'e', 'f', 'g'), () => 'gh: Forbidden (HTTP 403)'), /none of 6 files could be deleted/);
});

test('a bundle is as old as its newest file, so a cutoff between its two halves takes neither', () => {
	const at = (name: string, day: number) => ({ name, created: new Date(Date.UTC(2026, 0, day)).toISOString() });
	const rows = [at('a.tar.gz', 1), at('a.manifest.json', 3), at('old.tar.gz', 1), at('old.manifest.json', 1), at('kept.tar.gz', 1), at('kept.manifest.json', 1), at('lone.tar.gz', 3)];
	const day = (of: number) => Date.UTC(2026, 0, of);
	assert.deepEqual(agedAssets(rows, day(2), day(4), new Set(['kept'])).map(({ name }) => name), ['old.tar.gz', 'old.manifest.json', 'lone.tar.gz']);
});
