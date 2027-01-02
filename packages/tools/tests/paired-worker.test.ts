import { execFileSync } from 'node:child_process';
import { arenaReadings } from '../src/profile/paired-memory.ts';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { CallsResult } from '../src/profile/paired-calls.ts';
import { measure, type WorkerRequest, type WorkerResult } from '../src/profile/paired-worker.ts';
import { workload } from '../src/profile/paired-workloads.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const WORKER = join(ROOT, 'packages/tools/dist/profile/paired-worker.js');

function run(request: Omit<WorkerRequest, 'out' | 'tree' | 'gc'> & { readonly gc?: boolean }, env: NodeJS.ProcessEnv = {}): WorkerResult {
	const out = join(mkdtempSync(join(tmpdir(), 'paired-worker-')), 'result.json');
	execFileSync(process.execPath, ['--expose-gc', WORKER, JSON.stringify({ gc: false, ...request, tree: ROOT, out })], {
		env: { ...process.env, NODE_ENV: 'production', ...env },
		stdio: ['ignore', 'ignore', 'inherit']
	});
	return JSON.parse(readFileSync(out, 'utf8')) as WorkerResult;
}

interface RecordedEngine {
	readonly api: string | undefined;
	readonly disposed: number;
}

/** A version's tree whose engine only builds names, by the `portable` source given for the portable one, and records how often it is disposed. */
function recordingTree(portable: string): { readonly tree: string; readonly engines: () => Promise<readonly RecordedEngine[]> } {
	const tree = mkdtempSync(join(tmpdir(), 'paired-engines-'));
	const dist = join(tree, 'packages/rust/dist');
	mkdirSync(dist, { recursive: true });
	writeFileSync(join(tree, 'package.json'), JSON.stringify({ type: 'module' }));
	writeFileSync(
		join(dist, 'index.js'),
		`export const engines = [];
const direct = (text) => ({ $text: () => text });
const portable = ${portable};
const createEngine = async ({ api }) => {
	const engine = { api, disposed: 0, build: { identifier: api === undefined ? direct : portable }, diagnostics: {}, dispose: () => void engine.disposed++ };
	engines.push(engine);
	return engine;
};
export default { createEngine };
`
	);
	const engines = async () => ((await import(pathToFileURL(join(dist, 'index.js')).href)) as { readonly engines: readonly RecordedEngine[] }).engines;
	return { tree, engines };
}

describe('the paired worker', { timeout: 120_000 }, () => {
	it('times a fixed count of batches, with its CPU time and output identity', () => {
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 200, count: 3 });
		expect(result.count).toBe(3);
		expect(Object.keys(result.rows)).toContain('corpus.parseMs');
		for (const times of Object.values(result.rows)) expect(times).toHaveLength(3);
		expect(result.cpu.userMicros).toBeGreaterThan(0);
		expect(result.peakRssBytes).toBeGreaterThan(16 * 2 ** 20);
		expect(result.contextSwitches.voluntary + result.contextSwitches.involuntary).toBeGreaterThanOrEqual(0);
		expect(result.signature).toMatch(/^[0-9a-f]{64}$/);
		expect(result.byEntry?.length).toBeGreaterThan(0);
	});

	it('calibrates its count to the window when none is given', () => {
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 200, count: null }, { SMTREE_PAIRED_WINDOW_MS: '300' });
		expect(result.count).toBeGreaterThanOrEqual(1);
		expect(result.wallMs).toBeGreaterThanOrEqual(300);
		expect(result.wallMs).toBeLessThan(900);
	});

	it('gives the same identity in both node storages', () => {
		const object = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'corpus', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 1 });
		expect(arena.signature).toBe(object.signature);
	});

	it('times the corpus pipeline again after forced collection only when asked', () => {
		const plain = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 0, count: 2 });
		const forced = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 0, count: 2, gc: true });
		expect(plain.rows['corpus.matchedPipelineMs']).toBeUndefined();
		expect(forced.rows['corpus.matchedPipelineMs']).toHaveLength(2);
		expect(forced.signature).toBe(plain.signature);
	});

	it('times every construction case, then the long list after them', () => {
		const result = run({ kind: 'construction', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		expect(result.rows['construction.2000 distinct name.buildMs']).toHaveLength(1);
		expect(result.rows['construction.8000 commented.pipelineMs']).toHaveLength(1);
		expect(result.rows['construction.longList.editMs']).toHaveLength(7);
		expect(result.byEntry?.map((entry) => entry.name)).toContain('49153 parsed items after construction');
		expect(result.byEntry).toHaveLength(9);
	});

	it('skips the corpus renders and edits no named row times', () => {
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 0, count: 1, rows: ['queryMs'] });
		expect(result.rows['corpus.queryMs']).toHaveLength(1);
		expect(result.rows['corpus.renderMs']).toBeUndefined();
		expect(result.rows['corpus.editMs']).toBeUndefined();
		expect(result.byEntry?.some((entry) => entry.rendered !== undefined || Object.keys(entry.edits).length > 0)).toBe(false);
	});

	it('skips the long list after the construction cases when rows are named', () => {
		const result = run({ kind: 'construction', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1, rows: ['construction:buildMs'] });
		expect(result.rows['construction.2000 distinct name.buildMs']).toHaveLength(1);
		expect(Object.keys(result.rows).some((row) => row.startsWith('construction.longList.'))).toBe(false);
	});

	it('times the long list alone', () => {
		const result = run({ kind: 'list', grammar: 'rust', storage: 'arena', warmupMs: 0, count: 2 });
		expect(result.rows['list.editMs']).toHaveLength(2);
		expect(result.byEntry?.map((entry) => entry.name)).toEqual(['49153 parsed items']);
	});

	it('builds and renders each commented list, the same render in both node storages', () => {
		const object = run({ kind: 'commented-list', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'commented-list', grammar: 'rust', storage: 'arena', warmupMs: 0, count: 2 });
		expect(arena.rows['commented-list.800 commented items.buildMs']).toHaveLength(2);
		expect(arena.rows['commented-list.6400 commented items.renderMs']).toHaveLength(2);
		expect(arena.byEntry?.map((entry) => entry.name)).toEqual(['800 commented items', '1600 commented items', '3200 commented items', '6400 commented items']);
		expect(arena.signature).toBe(object.signature);
	});

	it('times each edit in place of each updated list, the same prints in both node storages', () => {
		const object = run({ kind: 'update', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'update', grammar: 'rust', storage: 'arena', warmupMs: 0, count: 2 });
		const steps = ['firstRenameMs', 'secondRenameMs', 'repeatRenameMs', 'reverseMs', 'printMs', 'renameAfterPrintMs', 'reverseAfterPrintMs', 'firstReverseMs'];
		expect(Object.keys(arena.rows).sort()).toEqual([800, 6400].flatMap((n) => steps.map((step) => `update.${n} updated items.${step}`)).sort());
		for (const times of Object.values(arena.rows)) expect(times).toHaveLength(2);
		expect(arena.byEntry?.map((entry) => entry.name)).toEqual(['800 updated items', '6400 updated items']);
		expect(arena.signature).toBe(object.signature);
	});

	it('times each way to write the last slot of a method, the same prints in both node storages', () => {
		const object = run({ kind: 'last-slot', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'last-slot', grammar: 'rust', storage: 'arena', warmupMs: 0, count: 2 });
		expect(Object.keys(arena.rows).sort()).toEqual(['last-slot.2000 written methods.draftMs', 'last-slot.2000 written methods.setMs']);
		for (const times of Object.values(arena.rows)) expect(times).toHaveLength(2);
		expect(arena.signature).toBe(object.signature);
	});

	it('times the plain names of each builder, the same texts in both node storages', () => {
		const object = run({ kind: 'names', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'names', grammar: 'rust', storage: 'arena', warmupMs: 0, count: 2 });
		expect(Object.keys(arena.rows).sort()).toEqual(['names.20000 plain names.directMs', 'names.20000 plain names.portableMs']);
		for (const times of Object.values(arena.rows)) expect(times).toHaveLength(2);
		expect(arena.signature).toBe(object.signature);
	});

	it('times each way to name the modifiers of a function, the same prints in both node storages', () => {
		const object = run({ kind: 'modifiers', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'modifiers', grammar: 'rust', storage: 'arena', warmupMs: 0, count: 2 });
		expect(Object.keys(arena.rows).sort()).toEqual(['heldMs', 'listedMs', 'writtenMs'].map((step) => `modifiers.4000 functions with modifiers.${step}`));
		for (const times of Object.values(arena.rows)) expect(times).toHaveLength(2);
		expect(arena.signature).toBe(object.signature);
	});

	it('takes both engines of the plain names from its caller, which disposes them', async () => {
		const request = { kind: 'names', grammar: 'rust', storage: 'object', tree: ROOT, gc: false } as const;
		const asked: (string | undefined)[] = [];
		const nameAt = (text: string) => ({ $text: () => text });
		const load = await workload(request, async (api) => {
			asked.push(api);
			return { build: { identifier: nameAt } } as never;
		});
		expect(asked).toEqual([undefined, 'portable']);
		expect(load.calibrated && (await load.sample(0)).identity).toMatchObject({ name: '20000 plain names' });
	});

	it.each([
		['after the run', 'direct', undefined],
		['when the run fails', "(text) => ({ $text: () => 'other' })", /name 0 reads as "other"/]
	])('disposes each engine it opened once, %s', async (_, portable, failure) => {
		const { tree, engines } = recordingTree(portable);
		const ran = measure({ kind: 'names', grammar: 'rust', storage: 'object', tree, gc: false, warmupMs: 0, count: 1, out: '' });
		if (failure === undefined) expect((await ran).count).toBe(1);
		else await expect(ran).rejects.toThrow(failure);
		expect((await engines()).map(({ api, disposed }) => [api, disposed])).toEqual([
			[undefined, 1],
			['portable', 1]
		]);
	});

	it('measures retained and held memory once, in bytes, with heap and external apart', () => {
		const retained = run({ kind: 'memory', grammar: 'rust', storage: 'object', warmupMs: 0, count: 1 });
		expect(retained.rows['memory.heapUsedBytes']![0]).toBeGreaterThan(0);
		const held = run({ kind: 'held-unread', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 1 });
		expect(Object.keys(held.rows).sort()).toEqual(['held-unread.arenaChunkBytes', 'held-unread.arenaCountTableBytes', 'held-unread.externalBytes', 'held-unread.heapUsedBytes', 'held-unread.rssBytes']);
		for (const bytes of Object.values(held.rows)) expect(bytes).toHaveLength(1);
		const read = arenaReadings([{ kind: 'held-unread', grammar: 'regex', version: 'feature', storage: 'arena', rows: held.rows }]);
		expect(read).toMatchObject([
			{ figure: 'arenaChunkBytes', bytes: held.rows['held-unread.arenaChunkBytes']![0], overCeiling: false },
			{ figure: 'arenaCountTableBytes', bytes: held.rows['held-unread.arenaCountTableBytes']![0], overCeiling: false }
		]);
	});

	it('writes a CPU profile of its timed window alone when asked', () => {
		const at = join(mkdtempSync(join(tmpdir(), 'paired-profile-')), 'window.cpuprofile');
		const warmupMs = 1000;
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs, count: 3, cpuProfile: at });
		const profile = JSON.parse(readFileSync(at, 'utf8')) as { readonly nodes: readonly unknown[]; readonly startTime: number; readonly endTime: number };
		expect(profile.nodes.length).toBeGreaterThan(1);
		const profiledMs = (profile.endTime - profile.startTime) / 1000;
		expect(profiledMs).toBeGreaterThanOrEqual(result.wallMs * 0.9);
		expect(profiledMs).toBeLessThan(result.wallMs + warmupMs);
	});

	it('counts native calls by phase, and garbage collections by kind, in each edit mode', () => {
		const calls = (mode: 'joint' | 'split' | 'noedit') => {
			const out = join(mkdtempSync(join(tmpdir(), 'paired-calls-')), 'calls.json');
			const request = { tree: ROOT, grammar: 'regex', storage: 'arena', mode, warmupMs: 50, windowMs: 200, out };
			execFileSync(process.execPath, ['--expose-gc', join(ROOT, 'packages/tools/dist/profile/paired-calls.js'), JSON.stringify(request)], {
				env: { ...process.env, NODE_ENV: 'production' },
				stdio: ['ignore', 'ignore', 'inherit']
			});
			return JSON.parse(readFileSync(out, 'utf8')) as CallsResult;
		};
		const joint = calls('joint');
		expect(Object.keys(joint.usPerTree).sort()).toEqual(['edit', 'parse', 'release', 'render']);
		expect(joint.batches).toBeGreaterThanOrEqual(50);
		expect(Object.keys(joint.calls).some((call) => call.startsWith('parse '))).toBe(true);
		expect(Object.keys(calls('split').usPerTree).sort()).toEqual(['parse', 'read', 'release', 'render', 'set']);
		expect(Object.keys(calls('noedit').usPerTree).sort()).toEqual(['parse', 'render']);
	});

	it('reads memory, live trees and collections after each batch only when asked for a trajectory', () => {
		expect(run({ kind: 'corpus', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 3 }).trajectory).toBeUndefined();
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 3, trajectory: true });
		expect(result.trajectory).toHaveLength(3);
		for (const reading of result.trajectory!) {
			expect(reading.rssBytes).toBeGreaterThan(16 * 2 ** 20);
			expect(reading.heapUsedBytes).toBeGreaterThan(0);
			expect(reading.externalBytes).toBeGreaterThan(0);
			expect(reading.liveTrees).toBe(0);
			for (const gc of Object.values(reading.gc)) expect(gc.n).toBeGreaterThan(0);
		}
	});

	it("renders every parity render fixture's input through the version's engine", () => {
		const result = run({ kind: 'render', grammar: 'regex', storage: 'object', warmupMs: 0, count: 2 });
		expect(Object.keys(result.rows)).toEqual(['render.fixtureRenderMs']);
		expect(result.rows['render.fixtureRenderMs']).toHaveLength(2);
		expect(Number(result.facts['fixtures'])).toBeGreaterThan(100);
		expect(result.inputs?.['render fixtures']).toMatch(/^[0-9a-f]{64}$/);
		expect(result.facts['inputs']).toBeUndefined();
	});

	it("parses each corpus entry's records and renders its root through the version's addon", () => {
		const result = run({ kind: 'hydration', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 2 });
		expect(Object.keys(result.rows).sort()).toEqual(['hydration.recordParseMs', 'hydration.recordPipelineMs', 'hydration.recordRenderMs']);
		expect(result.rows['hydration.recordPipelineMs']).toHaveLength(2);
		expect(Number(result.facts['entries'])).toBeGreaterThan(0);
		expect(result.facts['refused']).toBe('0');
	});

	it("runs the version's own validators, a pass of each bucket per batch, with each bucket's result as its entry", () => {
		const result = run({ kind: 'validation', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 1 });
		expect(result.rows['validation.read-render-parse.validatorMs']).toHaveLength(1);
		expect(result.rows['validation.ir-render-parse.validatorMs']).toHaveLength(1);
		expect(result.byEntry?.map((entry) => entry.name)).toEqual(['read-render-parse', 'factory-render-parse', 'ir-render-parse']);
		expect(result.inputs?.['corpus']).toMatch(/^[0-9a-f]{64}$/);
		expect(result.facts['corpus']).toBeUndefined();
	});

	it('reads the resident set after loading its grammar, then after loading every grammar', () => {
		const result = run({ kind: 'library', grammar: 'regex', storage: 'object', warmupMs: 0, count: 1 });
		const one = result.rows['library.oneGrammarRssBytes']![0]!;
		expect(one).toBeGreaterThan(16 * 2 ** 20);
		expect(result.rows['library.allGrammarsRssBytes']![0]).toBeGreaterThan(one);
	});

	// `tool paired-refs` needs Node. Bun applies this repository's tsconfig paths to built files too, so the worker
	// would load the engine once from `dist` and once from `src`.
	describe.skipIf(process.versions.bun !== undefined)('on the built side', () => {
		it('times it in its own kind', () => {
			const result = run({ kind: 'built', grammar: 'regex', storage: 'object', warmupMs: 0, count: 2 });
			expect(Object.keys(result.rows).every((row) => row.startsWith('built.'))).toBe(true);
			expect(result.count).toBe(2);
		});

		it('gives the same identity in both node storages', () => {
			const object = run({ kind: 'built', grammar: 'typescript', storage: 'object', warmupMs: 0, count: 1 });
			const arena = run({ kind: 'built', grammar: 'typescript', storage: 'arena', warmupMs: 0, count: 1 });
			expect(arena.signature).toBe(object.signature);
			expect(Number(object.facts['leaves'])).toBeGreaterThan(0);
		});
	});
});
