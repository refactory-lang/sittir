import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const SUMMARIZE = fileURLToPath(new URL('./summarize.py', import.meta.url));
const EARLIER = fileURLToPath(
	new URL('../../../docs/reviews/2026-10-29-paired-backends/benchmarks/object-benchmark-summary.json', import.meta.url)
);
const GRAMMARS = ['python', 'rust', 'typescript', 'regex', 'scm'];
const TREES = ['base', 'master', 'feature', 'prefold'];
const VERSIONS = TREES.flatMap((tree) => [tree, `${tree}-arena`]);
const CHANGED = new Set(['python 0 body', 'python 1 body', 'rust 2 items']);
const SAMPLE = { pipelineMs: 2, parseMs: 1, renderMs: 1, editMs: 0.5, releaseMs: 0.1, queryMs: 0.6, wholeReadMs: 1.5, textReadMs: 0.4, textRereadMs: 0.2, nonAsciiTextReadMs: 0.3, nonAsciiTextRereadMs: 0.1 };
const BUILT_SAMPLE = { builtTextReadMs: 0.3, builtTextRereadMs: 0.2, builtNonAsciiTextReadMs: 0.2, builtNonAsciiTextRereadMs: 0.1 };
const SECTION = { files: 1, sha256: 'a'.repeat(64) };
const NAMINGS = [
	[false, false, false, 'distinct name'],
	[true, false, false, 'reused name'],
	[false, true, false, 'many names'],
	[false, false, true, 'commented']
];

const labelled = (kind, version, grammar) => ({ grammar, nodeStorage: version.endsWith('-arena') ? 'arena' : 'object' });

function measured(dir, held, sampleOf, builtOf, labelOf, queriedOf, { trees, baseCodeEqualsMaster, rows, rounds = 5, arenaOnly = false }) {
	const runs = join(dir, 'runs');
	mkdirSync(runs, { recursive: true });
	const json = (name, value) => writeFileSync(join(dir, name), JSON.stringify(value));
	const receipts = [];
	const worker = (phase, version, round, grammar, name, value) => {
		receipts.push({ version, phase, round, grammar, load1: 1 });
		json(`runs/${name}.json`, value);
	};
	const builtRows = new Set(Object.keys(builtOf(trees[0])));
	const corpusRan = rows === undefined || rows.some((row) => !row.startsWith('construction:') && !builtRows.has(row));
	const builtRan = rows === undefined || rows.some((row) => builtRows.has(row));
	for (const version of trees.flatMap((tree) => (arenaOnly ? [`${tree}-arena`] : [tree, `${tree}-arena`]))) {
		for (let round = 0; round < rounds; round++) {
			for (const grammar of GRAMMARS) {
				const byEntry = rows !== undefined ? [] : [0, 1, 2, 3].map((at) => ({
					name: `${grammar} entry ${at}`,
					rendered: held(version, grammar, at, 'render', round),
					edits: Object.fromEntries(['body', 'items'].map((key) => [key, held(version, grammar, at, key, round)]))
				}));
				if (corpusRan)
					worker('corpus', version, round, grammar, `corpus-${grammar}-${version}-${round}`, {
						...labelOf('corpus', version, grammar),
						signature: { texts: held(version, grammar, 'corpus', 'leaf texts', round), leaves: 4, entries: 4, queried: queriedOf(version, grammar) },
						buildProfile: 'release',
						samples: [sampleOf(version)],
						samplesMatched: [sampleOf(version)],
						peakRssMB: 100,
						byEntry
					});
				if (builtRan)
					worker('built', version, round, grammar, `built-${grammar}-${version}-${round}`, {
						...labelOf('built', version, grammar),
						signature: { texts: held(version, grammar, 'built', 'leaf texts', round), leaves: 4 },
						buildProfile: 'release',
						samples: [builtOf(version)],
						samplesMatched: [builtOf(version)],
						peakRssMB: 100
					});
			}
			const samples = [2000, 8000].flatMap((n) =>
				NAMINGS.flatMap(([reuse, many, commented, naming]) => {
					const edited = held(version, 'construction', n, naming, round);
					return Array.from({ length: 7 }, () => ({
						n,
						reuse,
						many,
						commented,
						renderSha256: 'render',
						editedSha256: edited,
						pipelineMs: 1,
						buildMs: 1,
						renderMs: 1,
						editMs: 1,
						releaseMs: 0
					}));
				})
			);
			const longList = Array.from({ length: 7 }, () => ({
				items: 49153,
				editMs: 1,
				renderMs: version.endsWith('-arena') ? 2 : 1,
				releaseMs: 0,
				renderSha256: held(version, 'long list', 49153, 'edited', round)
			}));
			if (rows === undefined || rows.some((row) => row.startsWith('construction:'))) worker('timing', version, round, null, `timing-rust-${version}-${round}`, { buildProfile: 'release', samples, longList });
			const alone = Array.from({ length: 7 }, () => ({
				items: 49153,
				editMs: version.endsWith('-arena') ? 3 : 1,
				renderMs: 1,
				releaseMs: 0,
				renderSha256: held(version, 'long list', 49153, 'edited in its own process', round)
			}));
			if (rows === undefined) worker('list', version, round, null, `list-rust-${version}-${round}`, { buildProfile: 'release', longList: alone });
		}
		for (let round = 0; round < (rows === undefined ? Math.min(3, rounds) : 0); round++) {
			worker('memory', version, round, null, `memory-rust-${version}-${round}`, {
				buildProfile: 'release',
				samples: [{ delta: { heapUsed: 1, external: 1, arrayBuffers: 1, rss: 1 } }],
				arenaMemory: null
			});
			for (const mode of ['read', 'unread', 'dropped'])
				for (const grammar of GRAMMARS) worker('held', version, round, grammar, `held-${mode}-${grammar}-${version}-${round}`, { buildProfile: 'release', entries: 2, nodes: 4, delta: { heapUsed: 1, external: 1, rss: 1 } });
		}
	}
	json('runs/receipts.json', receipts);
	const commits = { base: 'b'.repeat(40), master: 'c'.repeat(40), feature: 'f'.repeat(40), prefold: 'e'.repeat(40) };
	json('refs.json', {
		base: commits.base,
		master: commits.master,
		feature: commits.feature,
		baseCodeEqualsMaster,
		candidates: { prefold: { commit: commits.prefold, ref: 'prefold' } }
	});
	for (const tree of trees) {
		json(`before-${tree}.json`, {
			commit: commits[tree],
			machine: { cpu: 'cpu', cores: 4, memory: 2 ** 34 },
			runner: { os: 'linux', arch: 'arm64', image: 'image', imageVersion: '1' },
			workingTreeDiffSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
			sections: { runtimeSource: SECTION, compiledRuntime: SECTION, nativeAndWasm: SECTION }
		});
		json(`build-path-${tree}.json`, {});
	}
	writeFileSync(join(dir, 'build-path.md'), 'Every tree is built with its own build driver.');
}

const featureLike = (version) => ['feature', 'prefold'].includes(version.replace(/-arena$/, ''));
const outputOf = (version, grammar, at, key) =>
	grammar === 'construction'
		? featureLike(version) && at === 8000 && key === 'reused name'
			? 'g'
			: 'x'
		: featureLike(version) && CHANGED.has(`${grammar} ${at} ${key}`)
			? 'changed'
			: 'kept';

function summarize(held, identity, sampleOf = () => SAMPLE, builtOf = () => BUILT_SAMPLE, labelOf = labelled, queriedOf = () => 10, measuring = { trees: TREES, baseCodeEqualsMaster: false }) {
	const dir = mkdtempSync(join(tmpdir(), 'paired-refs-summary-'));
	try {
		measured(dir, held, sampleOf, builtOf, labelOf, queriedOf, measuring);
		const { GITHUB_STEP_SUMMARY: _, ...env } = process.env;
		const filter = measuring.rows === undefined ? [] : ['--rows', measuring.rows.join(' ')];
		const run = spawnSync('python3', [SUMMARIZE, dir, EARLIER, '--identity', identity, ...filter], { encoding: 'utf8', env });
		const written = join(dir, 'summary.json');
		const summary = existsSync(written) ? JSON.parse(readFileSync(written, 'utf8')) : undefined;
		const markdown = existsSync(join(dir, 'summary.md')) ? readFileSync(join(dir, 'summary.md'), 'utf8') : undefined;
		return { status: run.status, stdout: run.stdout, stderr: run.stderr, summary, markdown };
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const FROM_BASE = [
	{ grammar: 'construction', entry: '8000 function roots, reused name', key: 'render and edit' },
	{ grammar: 'python', entry: '#0 python entry 0', key: 'edit body' },
	{ grammar: 'python', entry: '#1 python entry 1', key: 'edit body' },
	{ grammar: 'rust', entry: '#2 rust entry 2', key: 'edit items' }
];

test('identity feature passes and lists where feature differs from base, with each version held at feature or at base', () => {
	const { status, summary } = summarize(outputOf, 'feature');
	assert.equal(status, 0);
	assert.deepEqual(summary.mismatches, []);
	assert.deepEqual(summary.differFromBase, FROM_BASE);
	for (const version of VERSIONS) {
		assert.deepEqual(
			summary.heldOnDifferencesFromBase[version],
			featureLike(version) ? { atIdentity: 4, atBase: 0 } : { atIdentity: 0, atBase: 4 },
			version
		);
	}
});

test('identity base fails a version that differs from base and names each entry', () => {
	const { status, summary } = summarize(outputOf, 'base');
	assert.equal(status, 1);
	assert.deepEqual(summary.differFromBase, []);
	const feature = summary.mismatches.find((line) => line.startsWith('feature rounds 0, 1, 2, 3, 4: 4 apart from base'));
	assert.ok(feature, summary.mismatches.join('\n'));
	assert.match(feature, /python #0 python entry 0: edit body/);
	assert.match(feature, /construction, 8000 function roots, reused name/);
});

test('a candidate that keeps base output where feature differs passes, and its count shows it', () => {
	const held = (version, ...at) => outputOf(version.startsWith('prefold') ? 'base' : version, ...at);
	const { status, summary } = summarize(held, 'feature');
	assert.equal(status, 0);
	assert.deepEqual(summary.heldOnDifferencesFromBase.prefold, { atIdentity: 0, atBase: 4 });
});

test('a version holding neither the identity output nor base output fails and names the entry', () => {
	const held = (version, grammar, at, key) =>
		version.startsWith('master') && grammar === 'python' && at === 0 && key === 'body'
			? 'third'
			: outputOf(version, grammar, at, key);
	const { status, summary } = summarize(held, 'feature');
	assert.equal(status, 1);
	assert.deepEqual(summary.mismatches, [
		'master rounds 0, 1, 2, 3, 4: 1 apart from feature: python #0 python entry 0: edit body',
		'master-arena rounds 0, 1, 2, 3, 4: 1 apart from feature: python #0 python entry 0: edit body'
	]);
});

test('an arena read apart from the same tree read in object storage fails, even at base output where feature differs from base', () => {
	const held = (version, ...at) => (version === 'feature-arena' ? outputOf('base', ...at) : outputOf(version, ...at));
	const { status, summary } = summarize(held, 'feature');
	assert.equal(status, 1);
	assert.ok(
		summary.mismatches.includes(
			'feature-arena rounds 0, 1, 2, 3, 4: 4 apart from feature: construction, 8000 function roots, reused name, python #0 python entry 0: edit body, python #1 python entry 1: edit body, rust #2 rust entry 2: edit items'
		),
		summary.mismatches.join('\n')
	);
});

for (const [what, at] of [
	['corpus edit', ['python', 0, 'body']],
	['construction case', ['construction', 8000, 'reused name']]
]) {
	test(`a version whose ${what} holds the identity output in round 0 and base output after fails, in both storages`, () => {
		const held = (version, grammar, entry, key, round) =>
			version.startsWith('prefold') && round > 0 && `${grammar} ${entry} ${key}` === at.join(' ')
				? outputOf('base', grammar, entry, key)
				: outputOf(version, grammar, entry, key);
		const { status, summary } = summarize(held, 'feature');
		assert.equal(status, 1);
		const named =
			what === 'corpus edit' ? 'python #0 python entry 0: edit body' : 'construction, 8000 function roots, reused name';
		assert.deepEqual(summary.mismatches, [
			`prefold rounds 1, 2, 3, 4: 1 apart from its round 0: ${named}`,
			`prefold-arena rounds 1, 2, 3, 4: 1 apart from its round 0: ${named}`
		]);
	});
}

test('a construction case is keyed by its roots and its naming, so one naming apart is named alone', () => {
	const held = (version, grammar, at, key) =>
		version.startsWith('master') && grammar === 'construction' && at === 2000 && key === 'many names'
			? 'third'
			: outputOf(version, grammar, at, key);
	const { status, summary } = summarize(held, 'feature');
	assert.equal(status, 1);
	assert.deepEqual(summary.mismatches, [
		'master rounds 0, 1, 2, 3, 4: 1 apart from feature: construction, 2000 function roots, many names',
		'master-arena rounds 0, 1, 2, 3, 4: 1 apart from feature: construction, 2000 function roots, many names'
	]);
});

test('built roots that carry a comment are a construction case of their own, named apart from the uncommented ones', () => {
	const held = (version, grammar, at, key) =>
		version.startsWith('master') && grammar === 'construction' && at === 8000 && key === 'commented'
			? 'third'
			: outputOf(version, grammar, at, key);
	const { status, summary } = summarize(held, 'feature');
	assert.equal(status, 1);
	assert.deepEqual(summary.mismatches, [
		'master rounds 0, 1, 2, 3, 4: 1 apart from feature: construction, 8000 function roots, commented',
		'master-arena rounds 0, 1, 2, 3, 4: 1 apart from feature: construction, 8000 function roots, commented'
	]);
	assert.deepEqual(
		summary.construction.map((row) => [row.functionRoots, row.commented]),
		[2000, 8000].flatMap((n) => [[n, false], [n, false], [n, false], [n, true]])
	);
});

test('the parsed long list reports arena over object for each tree, and the feature over master in arena', () => {
	const { status, summary } = summarize(outputOf, 'feature');
	assert.equal(status, 0);
	assert.equal(summary.longList.items, 49153);
	for (const tree of TREES) assert.equal(summary.longList.pairs[`${tree}-arena/${tree}`].renderMs.ratio, 2, tree);
	assert.equal(summary.longList.pairs['feature-arena/master-arena'].renderMs.ratio, 1);
});

test('the parsed long list alone in its own process is reported beside the one after the construction batches', () => {
	const { status, summary } = summarize(outputOf, 'feature');
	assert.equal(status, 0);
	assert.equal(summary.longListAlone.items, 49153);
	for (const tree of TREES) {
		assert.equal(summary.longListAlone.pairs[`${tree}-arena/${tree}`].editMs.ratio, 3, tree);
		assert.equal(summary.longList.pairs[`${tree}-arena/${tree}`].editMs.ratio, 1, tree);
	}
});

test("arena storage's null pair, master-arena over base-arena, is reported beside object storage's and, like it, is held to no bar", () => {
	const slower = { ...SAMPLE, pipelineMs: 3 };
	const { status, summary } = summarize(outputOf, 'feature', (version) =>
		['master', 'master-arena', 'feature-arena'].includes(version) ? slower : SAMPLE
	);
	assert.equal(status, 0);
	for (const row of summary.corpus) {
		assert.equal(row.pairs['master/base'].pipelineMs.ratio, 1.5, row.grammar);
		assert.equal(row.pairs['master-arena/base-arena'].pipelineMs.ratio, 1.5, row.grammar);
	}
	for (const row of summary.construction) assert.ok(row.pairs['master-arena/base-arena'], `${row.functionRoots} roots`);
	assert.deepEqual(
		summary.overBar,
		GRAMMARS.map((grammar) => `${grammar} feature-arena ×1.500`)
	);
});

test('a version whose edited long list renders apart is named', () => {
	const held = (version, grammar, at, key) =>
		version.startsWith('master') && grammar === 'long list' ? 'third' : outputOf(version, grammar, at, key);
	const { status, summary } = summarize(held, 'feature');
	assert.equal(status, 1);
	assert.deepEqual(summary.mismatches, [
		'master rounds 0, 1, 2, 3, 4: 2 apart from feature: long list, 49153 parsed items, long list, 49153 parsed items, edited in its own process',
		'master-arena rounds 0, 1, 2, 3, 4: 2 apart from feature: long list, 49153 parsed items, long list, 49153 parsed items, edited in its own process'
	]);
});

test('an identity that names no tree is refused', () => {
	const { status, stderr } = summarize(outputOf, 'nightly');
	assert.notEqual(status, 0);
	assert.match(stderr, /identity nightly is none of base, master, feature, prefold/);
});

test('a version whose query visits another count of descendants than the identity tree and base fails and names it', () => {
	const queriedOf = (version, grammar) => (version === 'master-arena' && grammar === 'python' ? 9 : 10);
	const { status, summary } = summarize(outputOf, 'feature', () => SAMPLE, () => BUILT_SAMPLE, labelled, queriedOf);
	assert.equal(status, 1);
	assert.deepEqual(summary.mismatches, [
		'master-arena rounds 0, 1, 2, 3, 4: python queried 9 descendants, feature 10 and base 10',
		'master-arena rounds 0, 1, 2, 3, 4: python queried 9 descendants, master 10'
	]);
});

test('an arena read whose query visits another count than the same tree in object storage fails', () => {
	const queriedOf = (version, grammar) => (featureLike(version) && grammar === 'rust' ? (version.endsWith('-arena') ? 12 : 11) : 10);
	const { status, summary } = summarize(outputOf, 'feature', () => SAMPLE, () => BUILT_SAMPLE, labelled, queriedOf);
	assert.equal(status, 1);
	assert.ok(summary.mismatches.includes('feature-arena rounds 0, 1, 2, 3, 4: rust queried 12 descendants, feature 11'), summary.mismatches.join('\n'));
});

test("the built-text rows are read from the built worker's own results, and the corpus worker's carry none", () => {
	const slower = { ...BUILT_SAMPLE, builtTextReadMs: 0.7 };
	const { status, summary } = summarize(outputOf, 'feature', () => SAMPLE, (version) => (version === 'feature-arena' ? slower : BUILT_SAMPLE));
	assert.equal(status, 0);
	for (const row of summary.corpus) {
		assert.equal(row.ms['feature-arena'].builtTextReadMs, 0.7, row.grammar);
		assert.equal(row.ms['base-arena'].builtTextReadMs, 0.3, row.grammar);
		assert.equal(row.ms['feature-arena'].textReadMs, 0.4, row.grammar);
	}
});

test("every row the built worker times is a row of the summary, the leaf split's included", () => {
	const split = { ...BUILT_SAMPLE, placedFirstTextMs: 0.05, nonAsciiLinkedTextAgainMs: 0.08 };
	const { status, summary } = summarize(outputOf, 'feature', () => SAMPLE, () => split);
	assert.equal(status, 0);
	for (const row of summary.corpus) {
		assert.equal(row.ms['feature-arena'].placedFirstTextMs, 0.05, row.grammar);
		assert.equal(row.ms['base-arena'].nonAsciiLinkedTextAgainMs, 0.08, row.grammar);
		assert.equal(row.pairs['feature-arena/base-arena'].placedFirstTextMs.ratio, 1, row.grammar);
	}
});

test('a run filtered to rows summarizes those rows alone and reads no worker the rows leave out', () => {
	const rows = ['queryMs', 'textRereadMs', 'builtTextRereadMs', 'placedTextAgainMs', 'construction:buildMs', 'construction:editMs'];
	const corpusRows = rows.filter((row) => !row.startsWith('construction:'));
	const unrendered = { parseMs: 1, queryMs: 0.6, wholeReadMs: 1.5, textReadMs: 0.4, textRereadMs: 0.2, nonAsciiTextReadMs: 0.3, nonAsciiTextRereadMs: 0.1 };
	const split = { ...BUILT_SAMPLE, placedTextAgainMs: 0.05 };
	const { status, stderr, summary, markdown } = summarize(outputOf, 'feature', () => unrendered, () => split, labelled, () => 10, { trees: TREES, baseCodeEqualsMaster: false, rows });
	assert.equal(status, 0, stderr);
	assert.deepEqual(summary.rows, rows);
	for (const row of summary.corpus) for (const version of VERSIONS) assert.deepEqual(Object.keys(row.ms[version]), corpusRows, `${row.grammar} ${version}`);
	assert.equal(summary.construction.length, 8);
	for (const row of summary.construction) for (const version of VERSIONS) assert.deepEqual(Object.keys(row.ms[version]), ['buildMs', 'editMs'], `${row.functionRoots} ${version}`);
	assert.deepEqual([summary.longList, summary.longListAlone, summary.memory, summary.heldTrees], [null, null, {}, {}]);
	const corpusTable = markdown.split('### Corpus')[1].split('###')[0];
	const phases = corpusTable.split('\n').filter((line) => line.startsWith('| python |')).map((line) => line.split(' | ')[1]);
	assert.deepEqual(phases, ['descendants query', 'leaf text read again', 'built text read again', 'placedTextAgain']);
	const constructionTable = markdown.split('### Rust construction')[1].split('###')[0];
	assert.deepEqual([...new Set(constructionTable.split('\n').filter((line) => line.startsWith('| 2000 |')).map((line) => line.split(' | ')[2]))], ['build', 'edit']);
	assert.ok(!markdown.includes('### Rust parsed long list') && !markdown.includes('### Retained memory') && !markdown.includes('### Every corpus entry parsed'));
});

test('a run filtered to construction rows alone reads no corpus or built worker', () => {
	const { status, stderr, summary } = summarize(outputOf, 'feature', () => SAMPLE, () => BUILT_SAMPLE, labelled, () => 10, { trees: TREES, baseCodeEqualsMaster: false, rows: ['construction:buildMs'] });
	assert.equal(status, 0, stderr);
	assert.deepEqual([summary.corpus, summary.construction.length, Object.keys(summary.construction[0].ms.feature)], [[], 8, ['buildMs']]);
});

test('a run filtered to built rows alone reads no corpus worker', () => {
	const rows = ['builtTextRereadMs', 'placedTextAgainMs'];
	const split = { ...BUILT_SAMPLE, placedTextAgainMs: 0.05 };
	const { status, stderr, summary, markdown } = summarize(outputOf, 'feature', () => SAMPLE, () => split, labelled, () => 10, { trees: TREES, baseCodeEqualsMaster: false, rows });
	assert.equal(status, 0, stderr);
	assert.deepEqual(summary.mismatches, []);
	assert.deepEqual(summary.corpus.map((row) => row.grammar), GRAMMARS);
	for (const row of summary.corpus) for (const version of VERSIONS) assert.deepEqual(Object.keys(row.ms[version]), rows, `${row.grammar} ${version}`);
	assert.deepEqual(summary.construction, []);
	assert.ok(!markdown.includes('### Peak RSS per corpus worker'));
	assert.match(markdown, /nor the corpus worker/);
});

test('a run of fewer rounds reads the rounds each worker ran from the receipts', () => {
	const { status, stderr, summary, markdown } = summarize(outputOf, 'feature', () => SAMPLE, () => BUILT_SAMPLE, labelled, () => 10, { trees: TREES, baseCodeEqualsMaster: false, rounds: 2 });
	assert.equal(status, 0, stderr);
	assert.deepEqual(summary.mismatches, []);
	assert.equal(summary.corpus[0].pairs['feature/master'].parseMs.paired.length, 2);
	assert.equal(summary.corpus[0].pairs['feature/master'].builtTextRereadMs.paired.length, 2);
	assert.equal(summary.construction[0].pairs['feature/master'].buildMs.paired.length, 2);
	assert.ok(summary.memory.feature && summary.heldTrees.read.python.feature);
	assert.match(markdown, /median over two rounds/);
});

test('an arena-only run holds every version to the identity and base trees read in arena storage', () => {
	const arenaOnly = { trees: TREES, baseCodeEqualsMaster: false, arenaOnly: true };
	const arena = VERSIONS.filter((version) => version.endsWith('-arena'));
	const passing = summarize(outputOf, 'feature', () => SAMPLE, () => BUILT_SAMPLE, labelled, () => 10, arenaOnly);
	assert.equal(passing.status, 0, passing.stderr);
	assert.deepEqual(passing.summary.mismatches, []);
	assert.deepEqual(passing.summary.differFromBase, FROM_BASE);
	assert.deepEqual(Object.keys(passing.summary.corpus[0].ms), arena);
	assert.deepEqual(Object.keys(passing.summary.heldOnDifferencesFromBase), arena);
	assert.ok(Object.keys(passing.summary.corpus[0].pairs).every((pair) => pair.split('/').every((version) => version.endsWith('-arena'))));
	assert.match(passing.markdown, /Every version is its tree read with `nodeStorage: 'arena'`/);
	const failing = summarize(outputOf, 'base', () => SAMPLE, () => BUILT_SAMPLE, labelled, () => 10, arenaOnly);
	assert.equal(failing.status, 1);
	assert.ok(failing.summary.mismatches.some((line) => line.startsWith('feature-arena rounds 0, 1, 2, 3, 4: 4 apart from base')), failing.summary.mismatches.join('\n'));
});

for (const kind of ['corpus', 'built']) {
	test(`a ${kind} result whose leaf texts differ from the identity tree's is named`, () => {
		const held = (version, grammar, entry, key, _round) =>
			version === 'prefold-arena' && grammar === 'regex' && entry === kind ? 'other' : outputOf(version, grammar, entry, key);
		const { status, summary } = summarize(held, 'feature');
		assert.equal(status, 1);
		assert.deepEqual(summary.mismatches, [
			'prefold-arena rounds 0, 1, 2, 3, 4: 1 apart from feature: regex ' + kind + ' leaf texts',
			'prefold-arena rounds 0, 1, 2, 3, 4: 1 apart from prefold: regex ' + kind + ' leaf texts'
		]);
	});

	test(`a ${kind} result read with another grammar or storage than its file names is named`, () => {
		const labelOf = (at, version, grammar) =>
			at === kind && version === 'master-arena' && grammar === 'python' ? { grammar: 'rust', nodeStorage: 'object' } : labelled(at, version, grammar);
		const { status, summary } = summarize(outputOf, 'feature', () => SAMPLE, () => BUILT_SAMPLE, labelOf);
		assert.equal(status, 1);
		assert.deepEqual(summary.mismatches, [0, 1, 2, 3, 4].map((round) => `${kind}-python-master-arena-${round}.json holds rust in object storage`));
	});
}


const WITHOUT_BASE = TREES.filter((tree) => tree !== 'base');
const unmeasuredBase = (identity, baseCodeEqualsMaster = true) =>
	summarize(outputOf, identity, () => SAMPLE, () => BUILT_SAMPLE, labelled, () => 10, { trees: WITHOUT_BASE, baseCodeEqualsMaster });

test("with base's code equal to master's and base not measured, master stands for base in every comparison, and the summary says so", () => {
	const { status, stdout, summary } = unmeasuredBase('feature');
	assert.equal(status, 0, summary?.mismatches.join('\n'));
	assert.deepEqual(Object.keys(summary.versions), WITHOUT_BASE.flatMap((tree) => [tree, `${tree}-arena`]));
	assert.deepEqual(summary.differFromBase, FROM_BASE);
	for (const row of [...summary.corpus, ...summary.construction]) {
		assert.deepEqual(
			Object.keys(row.pairs).sort(),
			['feature-arena/master', 'feature-arena/master-arena', 'feature/master', 'prefold-arena/feature-arena', 'prefold-arena/master', 'prefold-arena/master-arena', 'prefold/feature', 'prefold/master']
		);
	}
	assert.match(stdout, /base `b{9}` \(merge base\): not measured, its code equal to master's outside docs\/ and \.claude\/; master stands for it/);
});

test('with base not measured, identity base is master', () => {
	const { status, summary } = unmeasuredBase('base');
	assert.equal(status, 1);
	assert.equal(summary.identity, 'master');
	assert.ok(summary.mismatches.some((line) => line.startsWith('feature rounds 0, 1, 2, 3, 4: 4 apart from master')), summary.mismatches.join('\n'));
});

test("a run that left base out though its code differs from master's is refused", () => {
	const { status, stderr } = unmeasuredBase('feature', false);
	assert.notEqual(status, 0);
	assert.match(stderr, /base was not measured, yet its code differs from master's/);
});
