import assert from 'node:assert/strict';
import test from 'node:test';
import { measuresLibrary, pairedArgs } from './paired-args.mjs';

const refs = (extra = {}) => ({ profile: 'release', baseCodeEqualsMaster: false, candidates: {}, ...extra });
const run = (extra = {}) => ({ refs: refs(), trees: '/t', arena: true, arenaOnly: false, identity: 'base', rows: [], kinds: [], profiled: [], traced: [], called: [], ...extra });
const after = (args, flag) => {
	const at = args.indexOf(flag);
	if (at < 0) return undefined;
	const end = args.findIndex((arg, index) => index > at && arg.startsWith('--'));
	return args.slice(at + 1, end < 0 ? undefined : end);
};
const versionsOf = (args) => args.slice(0, args.findIndex((arg) => arg.startsWith('--')));

test('measures each tree in object and arena storage, and compares each storage like for like, arena storage first, and feature in arena storage with feature in object storage', () => {
	const args = pairedArgs(run());
	assert.deepEqual(versionsOf(args), [
		'base=/t/base',
		'master=/t/master',
		'feature=/t/feature',
		'base-arena=/t/base@arena',
		'master-arena=/t/master@arena',
		'feature-arena=/t/feature@arena'
	]);
	assert.deepEqual(after(args, '--versus'), [
		'feature-arena/base-arena',
		'master-arena/base-arena',
		'feature/base',
		'master/base',
		'feature/master',
		'feature-arena/feature'
	]);
	assert.deepEqual(after(args, '--identity'), ['base']);
	assert.deepEqual(after(args, '--ceilings'), ['feature-arena']);
	assert.deepEqual(after(args, '--profile'), ['release']);
	assert.deepEqual(after(args, '--gc'), []);
	assert.equal(after(args, '--rows'), undefined);
});

test('gives a run whose merge base is master three comparisons, the arena one against feature in object storage', () => {
	assert.deepEqual(after(pairedArgs(run({ refs: refs({ baseCodeEqualsMaster: true }) })), '--versus'), ['feature-arena/master-arena', 'feature/master', 'feature-arena/feature']);
});

test('lets master stand for a merge base whose code equals it', () => {
	const args = pairedArgs(run({ refs: refs({ baseCodeEqualsMaster: true }), arena: false }));
	assert.deepEqual(versionsOf(args), ['master=/t/master', 'feature=/t/feature']);
	assert.deepEqual(after(args, '--versus'), ['feature/master']);
	assert.deepEqual(after(args, '--identity'), ['master']);
	assert.ok(!args.includes('--ceilings'), 'object storage has no arena to hold');
});

test('compares each candidate with the base and with feature, in both storages, and with itself across storages', () => {
	const args = pairedArgs(run({ refs: refs({ candidates: { split: { commit: 'c', ref: 'perf/split' } } }) }));
	assert.deepEqual(versionsOf(args).slice(-2), ['split=/t/split', 'split-arena=/t/split@arena']);
	assert.deepEqual(after(args, '--ceilings'), ['feature-arena', 'split-arena']);
	assert.deepEqual(
		after(args, '--versus').filter((comparison) => comparison.includes('split')),
		['split-arena/base-arena', 'split-arena/feature-arena', 'split/base', 'split/feature', 'split-arena/split']
	);
});

test('measures arena storage alone when asked, and refuses that without arena', () => {
	const args = pairedArgs(run({ arenaOnly: true }));
	assert.deepEqual(versionsOf(args), ['base-arena=/t/base@arena', 'master-arena=/t/master@arena', 'feature-arena=/t/feature@arena']);
	assert.deepEqual(after(args, '--versus'), ['feature-arena/base-arena', 'master-arena/base-arena']);
	assert.deepEqual(after(args, '--identity'), ['base-arena']);
	assert.throws(() => pairedArgs(run({ arena: false, arenaOnly: true })), /needs arena/);
});

test('decides only named rows, with no forced collection unless they ask for it, and profiles named grammars', () => {
	const args = pairedArgs(run({ rows: ['queryMs', 'construction:buildMs'], profiled: ['rust'] }));
	assert.deepEqual(after(args, '--rows'), ['queryMs', 'construction:buildMs']);
	assert.equal(after(args, '--gc'), undefined);
	assert.deepEqual(after(args, '--cpu-profile'), ['rust']);
	assert.equal(after(args, '--calls'), undefined);
	assert.equal(after(args, '--trajectory'), undefined);
});

test('measures named kinds, with the forced-collection work, and refuses kinds beside rows', () => {
	const args = pairedArgs(run({ kinds: ['validation', 'library'] }));
	assert.deepEqual(after(args, '--kinds'), ['validation', 'library']);
	assert.deepEqual(after(args, '--gc'), []);
	assert.equal(after(pairedArgs(run()), '--kinds'), undefined);
	assert.throws(() => pairedArgs(run({ kinds: ['validation'], rows: ['queryMs'] })), /names rows or kinds, not both/);
});

test('reads trajectories on named grammars', () => {
	assert.deepEqual(after(pairedArgs(run({ traced: ['regex', 'rust'] })), '--trajectory'), ['regex', 'rust']);
});

test('counts native calls on named grammars', () => {
	assert.deepEqual(after(pairedArgs(run({ called: ['regex', 'python'] })), '--calls'), ['regex', 'python']);
});

test('refuses an identity that names no tree', () => {
	assert.throws(() => pairedArgs(run({ identity: 'nobody' })), /identity nobody is none of base, master, feature/);
});

test("knows a run measures the library, by its kind or by one of its rows, so every tree's addons are built in one job", () => {
	assert.equal(measuresLibrary({ kinds: ['render', 'library'], rows: [] }), true);
	assert.equal(measuresLibrary({ kinds: [], rows: ['queryMs', 'allGrammarsRssBytes'] }), true);
	assert.equal(measuresLibrary({ kinds: ['render'], rows: [] }), false);
	assert.equal(measuresLibrary({ kinds: [], rows: [] }), false);
});
