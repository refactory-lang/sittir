import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Conditions } from '../src/profile/paired-conditions.ts';
import { run, type PairedSeams, type PairedSummary, type Receipt } from '../src/profile/paired.ts';
import { redecide } from '../src/profile/paired-redecide.ts';
import { REBUILT_CEILINGS } from '../src/profile/paired-memory.ts';
import { appendNoiseHistory, readNoiseHistory } from '../src/profile/paired-history.ts';
import type { BuildPath, TreeFingerprint } from '../src/profile/paired-gate.ts';
import type { CallsRequest, CallsResult } from '../src/profile/paired-calls.ts';
import type { Launch } from '../src/profile/paired-launch.ts';
import { TRAJECTORY_BATCHES, type WorkerRequest, type WorkerResult } from '../src/profile/paired-worker.ts';

const clean: Conditions = { idle: 95, load1: 0.5, memoryPressure: 'normal', thermal: 'nominal', busy: [] };

interface Script {
	readonly time: (request: WorkerRequest, call: number) => number;
	readonly rendered?: (request: WorkerRequest) => string;
	readonly fail?: (call: number) => boolean;
	readonly busy?: (call: number) => boolean;
	readonly rows?: (request: WorkerRequest) => readonly string[];
	readonly peak?: (request: WorkerRequest) => number;
	readonly count?: (request: WorkerRequest) => number;
	readonly rowTime?: (request: WorkerRequest, row: string) => number;
}

const MiB = 2 ** 20;
const MEMORY = 16 * 2 ** 30;
const BUILD_PATH: BuildPath = { profile: 'release', keptUnstrippedCopy: false, config: { '/t/.cargo/config.toml': 'abc' } };
const EMPTY_DIFF = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const fingerprintOf = (tree: string): TreeFingerprint => ({
	commit: `${tree.slice(3)}`.padEnd(40, '0'),
	sections: { runtimeSource: { sha256: '1'.repeat(64), files: 10 }, compiledRuntime: { sha256: '2'.repeat(64), files: 20 }, nativeAndWasm: { sha256: '3'.repeat(64), files: 3 } },
	workingTreeDiffSha256: tree === '/t/feature' ? '4'.repeat(64) : EMPTY_DIFF
});

function harness(script: Script) {
	const out = mkdtempSync(join(tmpdir(), 'paired-run-'));
	const requests: WorkerRequest[] = [];
	const launches: Launch[] = [];
	let conditionsRead = 0;
	const seams: PairedSeams = {
		harness: () => {},
		history: join(out, 'history.jsonl'),
		gate: async () => BUILD_PATH,
		fingerprint: fingerprintOf,
		sameFingerprint: () => {},
		installSize: () => 0,
		engineStamp: () => '0.1.0@one',
		waitIdle: async () => ({ reached: true, idle: 100, waitedMs: 0 }),
		readConditions: async () => ({ ...clean, busy: script.busy?.(conditionsRead++) ? ['rustc --crate-name peer'] : [] }),
		host: { platform: 'darwin', isolated: () => '', perf: () => null, memory: MEMORY },
		spawnWorker: async (request, launch) => {
			launches.push(launch);
			if (launch.perfOutput) writeFileSync(launch.perfOutput, '4000,,instructions,1,100.00,,\n7,,context-switches,1,100.00,,\n');
			const call = requests.push(request);
			if (script.fail?.(call)) throw new Error(`worker ${call} exited 1`);
			const ms = script.time(request, call);
			const count = request.count ?? script.count?.(request) ?? 4;
			const result = {
				count,
				...(request.trajectory && {
					trajectory: Array.from({ length: count }, (_, at) => ({
						rssBytes: (isFeature(request) ? 200 + at : 100) * MiB,
						heapUsedBytes: 10 * MiB,
						externalBytes: MiB,
						arrayBuffersBytes: 0,
						liveTrees: isFeature(request) ? at : 0,
						gc: { minor: { n: 2, ms: 1 } }
					}))
				}),
				rows: Object.fromEntries(
					(script.rows?.(request) ?? [`${request.kind}.parseMs`]).map((row) => {
						const at = script.rowTime?.(request, row) ?? ms;
						return [row, [at, at, at]];
					})
				),
				cpu: { userMicros: 1, systemMicros: 1 },
				contextSwitches: { voluntary: 2, involuntary: 3 },
				wallMs: ms * 3,
				peakRssBytes: script.peak?.(request) ?? 100 * MiB,
				signature: 'same',
				byEntry: [{ name: 'alternation', rendered: script.rendered?.(request) ?? 'same', edits: {} }],
				facts: {},
				cpuModel: 'test cpu',
				node: 'v24',
				v8: '13',
				buildProfile: 'release'
			} satisfies WorkerResult;
			writeFileSync(request.out, JSON.stringify(result));
			return result;
		}
	};
	const summary = (): PairedSummary => JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8')) as PairedSummary;
	const receipts = (): Receipt[] => JSON.parse(readFileSync(join(out, 'receipts.json'), 'utf8')) as Receipt[];
	return { out, seams, requests, launches, summary, receipts };
}

const options = (out: string, extra: object = {}) => ({
	versions: ['master=/t/master', 'feature=/t/feature'],
	grammars: ['regex'],
	kinds: ['corpus' as const],
	profile: 'release' as const,
	output: out,
	...extra
});

const isFeature = (request: WorkerRequest) => request.tree === '/t/feature';

describe("a paired run's resident sets", () => {
	it("caps every worker at half the machine's memory", async () => {
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out), h.seams)).toBe(0);
		expect(h.launches.every((launch) => launch.rssCap === MEMORY / 2)).toBe(true);
	});

	it('stops at a worker that fails, naming it', async () => {
		const h = harness({ time: () => 100, fail: (call) => call === 5 });
		const written: string[] = [];
		const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => written.push(String(chunk)) > 0);
		try {
			expect(await run(options(h.out), h.seams)).toBe(2);
		} finally {
			spy.mockRestore();
		}
		expect(written.join('')).toContain('the corpus worker of feature on regex: worker 5 exited 1');
		expect(existsSync(join(h.out, 'summary.json'))).toBe(false);
	});

	it("records each worker's peak and tables each version's median peak", async () => {
		const h = harness({ time: () => 100, peak: (request) => (isFeature(request) ? 300 : 100) * MiB });
		expect(await run(options(h.out), h.seams)).toBe(0);
		expect(h.receipts().every((r) => r.peakRssBytes === (r.version === 'feature' ? 300 : 100) * MiB)).toBe(true);
		expect(h.summary().peaks).toEqual([
			{ kind: 'corpus', grammar: 'regex', version: 'master', bytes: 100 * MiB },
			{ kind: 'corpus', grammar: 'regex', version: 'feature', bytes: 300 * MiB }
		]);
		expect(readFileSync(join(h.out, 'summary.md'), 'utf8')).toContain('| regex | corpus | 100.000 MiB | 300.000 MiB |');
	});
});

describe("a paired run's summary", () => {
	const markdownOf = (out: string) => readFileSync(join(out, 'summary.md'), 'utf8');

	it('states the build path the gate agreed on and fingerprints each tree', async () => {
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out), h.seams)).toBe(0);
		expect(h.summary().buildPath).toEqual(BUILD_PATH);
		expect(h.summary().trees.map((tree) => [tree.version, tree.fingerprint.commit.slice(0, 7)])).toEqual([
			['master', 'master0'],
			['feature', 'feature']
		]);
		const markdown = markdownOf(h.out);
		expect(markdown).toContain("Build path: every addon's stamp agrees: profile release, no unstripped copy, one build config of 1 file.");
		expect(markdown).toContain('| master | `master000` | 111111111111 (10) | 222222222222 (20) | 333333333333 (3) | clean |');
		expect(markdown).toContain('| feature | `feature00` | 111111111111 (10) | 222222222222 (20) | 333333333333 (3) | 444444444444 |');
	});

	it('tables each row by grammar, a ratio per comparison and a value per version', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : request.tree === '/t/candidate' ? 95 : 100) });
		expect(await run(options(h.out, { versions: ['master=/t/master', 'feature=/t/feature', 'candidate=/t/candidate'] }), h.seams)).toBe(0);
		const markdown = markdownOf(h.out);
		expect(markdown).toContain('## Times by grammar');
		expect(markdown).toContain('| grammar | row | feature/master | candidate/master | master | feature | candidate |');
		expect(markdown).toContain('| regex | corpus.parseMs | ×1.050 [×1.050–×1.050] | ×0.950 [×0.950–×0.950] | 100.000 ms | 105.000 ms | 95.000 ms |');
		expect(markdown).not.toContain('## Memory by grammar');
		expect(h.summary().values).toContainEqual({ kind: 'corpus', grammar: 'regex', row: 'corpus.parseMs', version: 'master', unit: 'ms', value: 100 });
	});

	it('tables memory rows apart from times, in MiB', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 2 * MiB : MiB) });
		expect(await run(options(h.out, { kinds: ['memory' as const], grammars: ['rust'] }), h.seams)).toBe(0);
		const markdown = markdownOf(h.out);
		expect(markdown).toContain('## Memory by grammar');
		expect(markdown).toContain('| rust | memory.parseMs | ×2.000 [×2.000–×2.000] | 1.000 MiB | 2.000 MiB |');
		expect(markdown).not.toContain('## Times by grammar');
	});
});

describe('a paired run filtered to rows', () => {
	const ROWS_BY_KIND: Readonly<Record<string, readonly string[]>> = {
		corpus: ['corpus.parseMs', 'corpus.textRereadMs'],
		built: ['built.builtTextRereadMs'],
		construction: ['construction.2000 distinct name.buildMs', 'construction.2000 distinct name.editMs'],
		library: ['library.oneGrammarRssBytes', 'library.allGrammarsRssBytes']
	};
	const byKind = (request: WorkerRequest) => ROWS_BY_KIND[request.kind] ?? [];
	const filtered = (out: string, rows: readonly string[]) => ({ ...options(out), grammars: ['regex', 'rust'], kinds: undefined, rows });

	it('runs only the kinds its rows need, tells each worker the rows, and decides only those rows', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : 100), rows: byKind });
		expect(await run(filtered(h.out, ['textRereadMs', 'construction:buildMs']), h.seams)).toBe(0);
		expect([...new Set(h.requests.map((request) => request.kind))].sort()).toEqual(['construction', 'corpus']);
		expect(h.requests.every((request) => request.rows?.join(' ') === 'textRereadMs construction:buildMs')).toBe(true);
		expect([...new Set(h.summary().rows.map((row) => row.row))].sort()).toEqual(['construction.2000 distinct name.buildMs', 'corpus.textRereadMs']);
		expect([...new Set(h.summary().control.map((row) => row.row))].sort()).toEqual(['construction.2000 distinct name.buildMs', 'corpus.textRereadMs']);
	});

	it('forces collections when its rows name the matched pipeline', async () => {
		const h = harness({ time: () => 100, rows: () => ['corpus.matchedPipelineMs'] });
		expect(await run(filtered(h.out, ['matchedPipelineMs']), h.seams)).toBe(0);
		expect(h.requests.every((request) => request.gc)).toBe(true);
	});

	it('refuses a row no worker it runs times, with exit 2 and no summary', async () => {
		const h = harness({ time: () => 100, rows: byKind });
		expect(await run(filtered(h.out, ['textRereadMs', 'noSuchMs']), h.seams)).toBe(2);
		expect(existsSync(join(h.out, 'summary.json'))).toBe(false);
	});

	it("takes a row an uncalibrated kind declares, such as the library's memory", async () => {
		const h = harness({ time: () => 100, rows: byKind });
		expect(await run(filtered(h.out, ['oneGrammarRssBytes']), h.seams)).toBe(0);
		expect([...new Set(h.requests.map((request) => request.kind))]).toEqual(['library']);
		expect([...new Set(h.summary().rows.map((row) => row.row))]).toEqual(['library.oneGrammarRssBytes']);
	});

	it('takes rows or worker kinds, not both', async () => {
		const h = harness({ time: () => 100, rows: byKind });
		await expect(run({ ...filtered(h.out, ['textRereadMs']), kinds: ['corpus'] }, h.seams)).rejects.toThrow('--rows or --kinds');
	});
});

describe("a paired run's comparisons", () => {
	const three = ['master=/t/master', 'feature=/t/feature', 'candidate=/t/candidate'];
	const sequence = (receipts: readonly Receipt[]) =>
		receipts
			.filter((r) => r.pair >= 0)
			.map((r) => `${r.versus} ${r.aa ? 'A/A' : 'A/B'}`)
			.filter((step, at, steps) => step !== steps[at - 1]);

	it('compares every version with the first by default, an A/A pair of the base at each end of each comparison', async () => {
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out, { versions: three }), h.seams)).toBe(0);
		expect(sequence(h.receipts())).toEqual(['feature/master A/A', 'feature/master A/B', 'feature/master A/A', 'candidate/master A/A', 'candidate/master A/B', 'candidate/master A/A']);
		expect([...new Set(h.summary().rows.map((r) => r.versus))]).toEqual(['feature/master', 'candidate/master']);
		expect(h.summary().control.map((c) => [c.version, c.ratios.length])).toEqual([['master', 4]]);
		expect(h.receipts().filter((r) => r.pair < 0).map((r) => [r.version, r.versus])).toEqual([['master', null]]);
		expect(new Set(h.receipts().map((r) => r.result)).size).toBe(h.receipts().length);
	});

	it('takes its comparisons from --versus, calibrating and controlling each on its own base', async () => {
		const h = harness({ time: () => 100, count: (request) => (isFeature(request) ? 6 : 4) });
		expect(await run(options(h.out, { versions: three, versus: ['candidate/feature', 'feature/master'] }), h.seams)).toBe(0);
		expect(h.receipts().filter((r) => r.pair < 0).map((r) => r.version)).toEqual(['feature', 'master']);
		const counts = (versus: string) => [...new Set(h.receipts().filter((r) => r.versus === versus).map((r) => r.count))];
		expect(counts('candidate/feature')).toEqual([6]);
		expect(counts('feature/master')).toEqual([4]);
		expect(sequence(h.receipts())).toEqual(['candidate/feature A/A', 'candidate/feature A/B', 'candidate/feature A/A', 'feature/master A/A', 'feature/master A/B', 'feature/master A/A']);
		expect(h.summary().control.map((c) => [c.version, c.ratios.length])).toEqual([
			['feature', 2],
			['master', 2]
		]);
		expect([...new Set(h.summary().rows.map((r) => r.versus))]).toEqual(['candidate/feature', 'feature/master']);
	});

	it('refuses a comparison of no measured version, of a version with itself, a version in none, and comparisons in an A/A run', async () => {
		const h = harness({ time: () => 100 });
		const refused = (extra: object) => run(options(h.out, { versions: three, ...extra }), h.seams);
		await expect(refused({ versus: ['candidate/nobody', 'feature/master'] })).rejects.toThrow('--versus candidate/nobody names a version not measured');
		await expect(refused({ versus: ['feature'] })).rejects.toThrow('--versus takes <other>/<base>');
		await expect(refused({ versus: ['feature/feature', 'candidate/master'] })).rejects.toThrow('--versus takes <other>/<base>');
		await expect(refused({ versus: ['feature/master', 'feature/master', 'candidate/master'] })).rejects.toThrow('names feature/master twice');
		await expect(refused({ versus: ['feature/master'] })).rejects.toThrow('candidate is in no --versus comparison');
		await expect(refused({ versions: ['master=/t/master'], aa: 2, versus: ['master/master'] })).rejects.toThrow('--aa');
		expect(h.requests).toHaveLength(0);
	});

	it('appends no A/A ratio to the history when the tree of any base moved', async () => {
		const h = harness({ time: () => 100 });
		const seams: PairedSeams = {
			...h.seams,
			sameFingerprint: (before) => {
				if (before.endsWith('before-feature.json')) throw new Error('moved');
			}
		};
		expect(await run(options(h.out, { versions: three, versus: ['candidate/feature', 'feature/master'] }), seams)).toBe(1);
		expect(readNoiseHistory(h.seams.history!)).toEqual([]);
	});
});

describe('the paired run', () => {
	it('decides on three agreeing pairs and runs no more', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : 100) });
		expect(await run(options(h.out), h.seams)).toBe(0);
		const row = h.summary().rows.find((r) => r.row === 'corpus.parseMs')!;
		expect(row.decision).toBe('slower');
		expect(row.ratios).toHaveLength(3);
		const abPairs = h.receipts().filter((r) => !r.aa && r.pair >= 0);
		expect(abPairs).toHaveLength(6);
	});

	it('adds pairs two at a time to nine when pairs straddle the band, then decides from the range', async () => {
		const straddle = [1.05, 1.0, 1.04, 1.01, 1.03, 0.99, 1.06, 1.0, 1.02];
		let pair = 0;
		const h = harness({ time: (request) => (isFeature(request) ? 100 * straddle[pair++ % straddle.length]! : 100) });
		expect(await run(options(h.out), h.seams)).toBe(0);
		const row = h.summary().rows[0]!;
		expect(row.ratios).toHaveLength(9);
		expect(row.decision).toBe('inconclusive');
	});

	it('gives every worker of a kind and grammar the count calibrated on the base', async () => {
		const h = harness({ time: () => 100 });
		await run(options(h.out), h.seams);
		expect(h.requests[0]!.count).toBeNull();
		expect(h.requests.slice(1).every((request) => request.count === 4)).toBe(true);
	});

	it('replaces one contaminated pair, and reports a second as contaminated, keeping every sample', async () => {
		const h = harness({ time: () => 100, busy: (read) => read >= 4 && read <= 8 });
		expect(await run(options(h.out), h.seams)).toBe(0);
		const summary = h.summary();
		expect(summary.rows[0]!.decision).toBe('contaminated');
		expect(summary.contaminated[0]!.reasons).toContain('busy: rustc --crate-name peer');
		expect(h.receipts().some((r) => r.contaminated.length > 0)).toBe(true);
	});

	it('stops at a failed worker with exit 2, keeping its receipts and writing no summary', async () => {
		const h = harness({ time: () => 100, fail: (call) => call === 4 });
		expect(await run(options(h.out), h.seams)).toBe(2);
		expect(h.receipts()).toHaveLength(3);
		expect(existsSync(join(h.out, 'summary.json'))).toBe(false);
	});

	it('exits 1 when a version gives other output, naming its entry and key', async () => {
		const h = harness({ time: () => 100, rendered: (request) => (isFeature(request) ? 'other' : 'same') });
		expect(await run(options(h.out), h.seams)).toBe(1);
		expect(h.summary().mismatches).toEqual([{ kind: 'corpus', grammar: 'regex', version: 'feature', against: 'master', apart: [{ entry: '#0 alternation', key: 'render' }] }]);
		const markdown = readFileSync(join(h.out, 'summary.md'), 'utf8');
		expect(markdown).toContain('## Not like for like');
		expect(markdown).toContain('#0 alternation: render');
	});

	it('passes the base where the named identity differs from it, listing the entries', async () => {
		const h = harness({ time: () => 100, rendered: (request) => (isFeature(request) ? 'new' : 'old') });
		expect(await run(options(h.out, { identity: 'feature' }), h.seams)).toBe(0);
		expect(h.summary().identity.differs).toEqual([{ kind: 'corpus', grammar: 'regex', entry: '#0 alternation', key: 'render' }]);
		expect(readFileSync(join(h.out, 'summary.md'), 'utf8')).toContain('## Entries where feature differs from master');
	});

	it('exits 1 when a tree changes during the run, naming it', async () => {
		const h = harness({ time: () => 100 });
		const seams: PairedSeams = {
			...h.seams,
			sameFingerprint: (before) => {
				if (before.endsWith('before-feature.json')) throw new Error('moved');
			}
		};
		expect(await run(options(h.out), seams)).toBe(1);
		expect(h.summary().moved).toEqual(['feature']);
	});

	it('runs an A/A study of the base alone, with its noise floor', async () => {
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out, { versions: ['master=/t/master'], aa: 5 }), h.seams)).toBe(0);
		const receipts = h.receipts().filter((r) => r.pair >= 0);
		expect(receipts).toHaveLength(10);
		expect(receipts.every((r) => r.aa)).toBe(true);
		expect(h.summary().rows).toEqual([]);
		expect(h.summary().control[0]!.ratios).toHaveLength(5);
	});

	it('keeps contaminated A/A pairs apart, with no floor when none is clean', async () => {
		const h = harness({ time: () => 100, busy: () => true });
		expect(await run(options(h.out, { versions: ['master=/t/master'], aa: 2 }), h.seams)).toBe(0);
		const control = h.summary().control[0]!;
		expect(control.ratios).toEqual([]);
		expect(control.contaminatedRatios).toHaveLength(2);
		expect(control.floor).toBeNull();
	});

	it('calibrates no memory kind, and decides its rows as larger or smaller', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 200 : 100) });
		expect(await run(options(h.out, { kinds: ['memory' as const], grammars: ['rust'] }), h.seams)).toBe(0);
		expect(h.requests.every((request) => request.count === 1)).toBe(true);
		const row = h.summary().rows[0]!;
		expect(row).toMatchObject({ decision: 'larger', unit: 'bytes', base: 100, other: 200 });
	});

	it('runs no more pairs for a row whose values give no ratio', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? -5 : 100) });
		expect(await run(options(h.out, { kinds: ['held-dropped' as const] }), h.seams)).toBe(0);
		expect(h.summary().rows[0]).toMatchObject({ decision: 'inconclusive', ratios: [], other: -5 });
		expect(h.receipts().filter((r) => !r.aa)).toHaveLength(6);
	});

	it('measures the rust kinds on rust alone, and the forced-collection ones only when asked', async () => {
		const h = harness({ time: () => 100 });
		await run(options(h.out, { kinds: undefined, grammars: ['regex', 'rust'] }), h.seams);
		const measured = new Set(h.receipts().map((r) => `${r.kind} ${r.grammar}`));
		expect(measured.has('construction rust')).toBe(true);
		expect(measured.has('construction regex')).toBe(false);
		expect([...measured].some((key) => key.startsWith('held') || key.startsWith('memory'))).toBe(false);
		expect(h.requests.every((request) => request.gc === false)).toBe(true);
	});

	it('pins every worker to the named CPUs on Linux, recording them', async () => {
		const h = harness({ time: () => 100 });
		const seams: PairedSeams = { ...h.seams, host: { platform: 'linux', isolated: () => '', perf: () => null, memory: MEMORY } };
		expect(await run(options(h.out, { cpus: '2-3' }), seams)).toBe(0);
		expect(h.launches.every((launch) => launch.cpus === '2-3')).toBe(true);
		expect(h.receipts().every((r) => r.cpus === '2-3')).toBe(true);
		expect(h.summary().cpus).toBe('2-3');
	});

	it('runs each worker once more under perf on Linux, apart from the timed rows', async () => {
		const h = harness({ time: () => 100 });
		const seams: PairedSeams = { ...h.seams, host: { platform: 'linux', isolated: () => '', perf: () => null, memory: MEMORY } };
		await run(options(h.out), seams);
		const timed = h.requests.length;
		const again = harness({ time: () => 100 });
		expect(await run(options(again.out, { diagnose: true }), { ...again.seams, host: seams.host })).toBe(0);
		expect(again.requests).toHaveLength(timed + 2);
		expect(again.receipts()).toHaveLength(timed);
		expect(again.summary().rows).toEqual(h.summary().rows);
		expect(again.summary().diagnostics.map((d) => [d.version, d.instructions, d.contextSwitches, d.unsupported])).toEqual([
			['master', 4000, 7, []],
			['feature', 4000, 7, []]
		]);
		expect(readFileSync(join(again.out, 'summary.md'), 'utf8')).toContain('## Diagnostic runs');
	});

	it('reports diagnostics unsupported where perf cannot run, running nothing more', async () => {
		const h = harness({ time: () => 100 });
		const seams: PairedSeams = { ...h.seams, host: { platform: 'linux', isolated: () => '', perf: () => 'perf is not installed', memory: MEMORY } };
		expect(await run(options(h.out, { diagnose: true }), seams)).toBe(0);
		expect(h.launches.some((launch) => launch.perfOutput)).toBe(false);
		expect(h.requests).toHaveLength(h.receipts().length);
		expect(h.summary().diagnostics[0]).toMatchObject({ instructions: null, contextSwitches: null, unsupported: ['perf is not installed'] });
	});

	it('profiles each kind once more on the named grammars for every version, apart from the timed rows', async () => {
		const plain = harness({ time: () => 100 });
		await run(options(plain.out, { grammars: ['regex', 'rust'] }), plain.seams);
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out, { grammars: ['regex', 'rust'], cpuProfile: ['rust'] }), h.seams)).toBe(0);
		const profiled = h.requests.flatMap((request) => (request.cpuProfile === undefined ? [] : [[request.tree, request.grammar, request.cpuProfile, request.out]]));
		expect(profiled).toEqual([
			['/t/master', 'rust', join(h.out, 'profiles', 'corpus-rust-master.cpuprofile'), join(h.out, 'profiles', 'corpus-rust-master.json')],
			['/t/feature', 'rust', join(h.out, 'profiles', 'corpus-rust-feature.cpuprofile'), join(h.out, 'profiles', 'corpus-rust-feature.json')]
		]);
		expect(h.requests).toHaveLength(plain.requests.length + 2);
		expect(h.receipts()).toHaveLength(plain.receipts().length);
		expect(h.summary().rows).toEqual(plain.summary().rows);
		expect(h.summary().profiles).toEqual([
			{ version: 'master', kind: 'corpus', grammar: 'rust', at: join(h.out, 'profiles', 'corpus-rust-master.cpuprofile') },
			{ version: 'feature', kind: 'corpus', grammar: 'rust', at: join(h.out, 'profiles', 'corpus-rust-feature.cpuprofile') }
		]);
		expect(readFileSync(join(h.out, 'summary.md'), 'utf8')).toContain('## CPU profiles');
	});

	it('counts native calls on the named grammars in every edit mode for every version, apart from the timed rows', async () => {
		const plain = harness({ time: () => 100 });
		await run(options(plain.out), plain.seams);
		const h = harness({ time: () => 100 });
		const asked: CallsRequest[] = [];
		const counted = (request: CallsRequest): CallsResult => ({
			trees: 100,
			batches: 50,
			usPerTree: request.mode === 'split' ? { parse: 10, render: 5, read: 3, set: 4, release: 1 } : request.mode === 'noedit' ? { parse: 9, render: 4 } : { parse: request.tree === '/t/feature' ? 12 : 10, render: 5, edit: 6, release: 1 },
			calls: { 'parse engine.parse': { perTree: 1, usPerTree: request.tree === '/t/feature' ? 8 : 7 } },
			gc: { minor: { perBatch: 2, usPerTree: 0.5 } },
			cpuModel: 'test cpu',
			sink: 1
		});
		const seams: PairedSeams = { ...h.seams, spawnCalls: async (request) => (asked.push(request), counted(request)) };
		expect(await run(options(h.out, { calls: ['regex'] }), seams)).toBe(0);
		expect(asked.map((request) => `${request.tree} ${request.grammar} ${request.mode}`)).toEqual([
			'/t/master regex joint',
			'/t/master regex split',
			'/t/master regex noedit',
			'/t/feature regex joint',
			'/t/feature regex split',
			'/t/feature regex noedit'
		]);
		expect(h.receipts()).toHaveLength(plain.receipts().length);
		expect(h.summary().rows).toEqual(plain.summary().rows);
		expect(h.summary().calls.map((entry) => [entry.version, entry.mode])).toEqual([
			['master', 'joint'],
			['master', 'split'],
			['master', 'noedit'],
			['feature', 'joint'],
			['feature', 'split'],
			['feature', 'noedit']
		]);
		const markdown = readFileSync(join(h.out, 'summary.md'), 'utf8');
		expect(markdown).toContain('## Native calls');
		expect(markdown).toContain('| µs per tree | master | feature | feature − master |');
		expect(markdown).toContain('| **parse** | 10.00 | 12.00 | +2.00 |');
		expect(markdown).toContain('| **read** | 3.00 | 3.00 | +0.00 |');
		expect(markdown).toContain('| **parse without edits** | 9.00 | 9.00 | +0.00 |');
		expect(markdown).toContain('| call parse engine.parse (calls/tree 1.00) | 7.00 | 8.00 | +1.00 |');
		expect(markdown).toContain('| gc minor (per batch 2.00) | 0.50 | 0.50 | +0.00 |');
	});

	it('reads memory, live trees and collections after each batch of each kind on the named grammars for every version, apart from the timed rows', async () => {
		const plain = harness({ time: () => 100 });
		await run(options(plain.out, { grammars: ['regex', 'rust'] }), plain.seams);
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out, { grammars: ['regex', 'rust'], trajectory: ['regex'] }), h.seams)).toBe(0);
		expect(h.requests.filter((request) => request.trajectory).map((request) => [request.tree, request.kind, request.grammar, request.count, request.out])).toEqual([
			['/t/master', 'corpus', 'regex', TRAJECTORY_BATCHES, join(h.out, 'trajectories', 'corpus-regex-master.json')],
			['/t/feature', 'corpus', 'regex', TRAJECTORY_BATCHES, join(h.out, 'trajectories', 'corpus-regex-feature.json')]
		]);
		expect(h.requests).toHaveLength(plain.requests.length + 2);
		expect(h.receipts()).toHaveLength(plain.receipts().length);
		expect(h.summary().rows).toEqual(plain.summary().rows);
		const last = TRAJECTORY_BATCHES - 1;
		expect(h.summary().trajectories).toEqual([
			{
				version: 'master',
				kind: 'corpus',
				grammar: 'regex',
				at: join(h.out, 'trajectories', 'corpus-regex-master.json'),
				batches: TRAJECTORY_BATCHES,
				first: { rssBytes: 100 * MiB, heapUsedBytes: 10 * MiB, externalBytes: MiB, arrayBuffersBytes: 0, liveTrees: 0, gc: { minor: { n: 2, ms: 1 } } },
				last: { rssBytes: 100 * MiB, heapUsedBytes: 10 * MiB, externalBytes: MiB, arrayBuffersBytes: 0, liveTrees: 0, gc: { minor: { n: 2, ms: 1 } } },
				peakRssBytes: 100 * MiB,
				gcPerBatch: { minor: { n: 2, ms: 1 } }
			},
			{
				version: 'feature',
				kind: 'corpus',
				grammar: 'regex',
				at: join(h.out, 'trajectories', 'corpus-regex-feature.json'),
				batches: TRAJECTORY_BATCHES,
				first: { rssBytes: 200 * MiB, heapUsedBytes: 10 * MiB, externalBytes: MiB, arrayBuffersBytes: 0, liveTrees: 0, gc: { minor: { n: 2, ms: 1 } } },
				last: { rssBytes: (200 + last) * MiB, heapUsedBytes: 10 * MiB, externalBytes: MiB, arrayBuffersBytes: 0, liveTrees: last, gc: { minor: { n: 2, ms: 1 } } },
				peakRssBytes: (200 + last) * MiB,
				gcPerBatch: { minor: { n: 2, ms: 1 } }
			}
		]);
		const markdown = readFileSync(join(h.out, 'summary.md'), 'utf8');
		expect(markdown).toContain('## Trajectories');
		expect(markdown).toContain(`| regex | corpus | feature | ${TRAJECTORY_BATCHES} | 200.0 → ${200 + last}.0 (${200 + last}.0) | 10.0 → 10.0 | 1.0 → 1.0 | 0 → ${last} | minor 2.00 (1.000 ms) |`);
	});

	it("labels the rows each version's own validator measures, which gate nothing", async () => {
		const h = harness({ time: () => 100, rows: () => ['validation.read-render-parse.validatorMs'] });
		expect(await run(options(h.out, { kinds: ['validation'] }), h.seams)).toBe(0);
		const markdown = readFileSync(join(h.out, 'summary.md'), 'utf8');
		expect(markdown).toContain("| regex | validation.read-render-parse.validatorMs (version's own validator) | feature/master |");
		expect(markdown).toContain("A row marked version's own validator is measured by each version's own validators");
		const plain = harness({ time: () => 100 });
		await run(options(plain.out), plain.seams);
		expect(readFileSync(join(plain.out, 'summary.md'), 'utf8')).not.toContain("version's own validator");
	});

	it("puts each tree's host install bytes in the fingerprint table when the library's memory is measured", async () => {
		const sized: string[] = [];
		const installSize = (tree: string, grammar: string): number => (sized.push(`${tree} ${grammar}`), tree === '/t/feature' ? 3 * MiB : 2 * MiB);
		const h = harness({ time: () => 100, rows: () => ['library.oneGrammarRssBytes'] });
		expect(await run(options(h.out, { kinds: ['library'] }), { ...h.seams, installSize })).toBe(0);
		expect(sized).toEqual(['/t/master regex', '/t/feature regex']);
		expect(h.summary().trees.map((tree) => tree.installBytes)).toEqual([{ regex: 2 * MiB }, { regex: 3 * MiB }]);
		expect(readFileSync(join(h.out, 'summary.md'), 'utf8')).toContain('| feature | `feature00` | 111111111111 (10) | 222222222222 (20) | 333333333333 (3) | 444444444444 | regex 3.0 MiB |');
		const plain = harness({ time: () => 100 });
		await run(options(plain.out), { ...plain.seams, installSize });
		expect(sized).toHaveLength(2);
	});

	it('refuses a trajectory on a grammar the run does not measure', async () => {
		const h = harness({ time: () => 100 });
		await expect(run(options(h.out, { trajectory: ['python'] }), h.seams)).rejects.toThrow('--trajectory python names a grammar the run does not measure');
	});

	it('refuses to count native calls on a grammar the run does not measure', async () => {
		const h = harness({ time: () => 100 });
		await expect(run(options(h.out, { calls: ['python'] }), h.seams)).rejects.toThrow('--calls python names a grammar the run does not measure');
	});

	it('refuses to profile a grammar the run does not measure', async () => {
		const h = harness({ time: () => 100 });
		await expect(run(options(h.out, { cpuProfile: ['python'] }), h.seams)).rejects.toThrow('--cpu-profile python names a grammar the run does not measure');
	});

	it('counts context switches from the worker on macOS, instructions unsupported', async () => {
		const h = harness({ time: () => 100 });
		expect(await run(options(h.out, { diagnose: true }), h.seams)).toBe(0);
		expect(h.summary().diagnostics[0]).toMatchObject({ instructions: null, contextSwitches: 5 });
		expect(h.summary().diagnostics[0]!.unsupported[0]).toContain('instructions');
	});

	it("widens a row's band by the noise floor of its earlier A/A pairs", async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : 100) });
		appendNoiseHistory(h.seams.history!, Array.from({ length: 20 }, () => ({ at: '2000-01-01', cpu: 'test cpu', grammar: 'regex', row: 'corpus.parseMs', ratio: 1.2 })));
		expect(await run(options(h.out), h.seams)).toBe(0);
		const row = h.summary().rows[0]!;
		expect(row.decision).toBe('equal');
		expect(row.floor).toBeCloseTo(0.2, 10);
		expect(row.delta).toBeCloseTo(0.2, 10);
	});

	it("gives a row whose grammar has no floor of its own the row's floor on the grammar its kind's A/A pairs measured", async () => {
		const h = harness({ time: (request) => (isFeature(request) && request.grammar === 'rust' ? 105 : 100) });
		appendNoiseHistory(h.seams.history!, Array.from({ length: 20 }, () => ({ at: '2000-01-01', cpu: 'test cpu', grammar: 'regex', row: 'corpus.parseMs', ratio: 1.2 })));
		expect(await run(options(h.out, { grammars: ['regex', 'rust'] }), h.seams)).toBe(0);
		const rust = h.summary().rows.find((row) => row.grammar === 'rust')!;
		expect(rust.ratios.every((ratio) => Math.abs(ratio - 1.05) < 1e-9)).toBe(true);
		expect(rust.floor).toBeCloseTo(0.2, 10);
		expect(rust.decision).toBe('equal');
	});

	it("appends each run's clean A/A ratios, and none of a contaminated pair or a moved base", async () => {
		const clean = harness({ time: () => 100 });
		await run(options(clean.out), clean.seams);
		expect(readNoiseHistory(clean.seams.history!).map((e) => [e.grammar, e.row, e.ratio])).toEqual([
			['regex', 'corpus.parseMs', 1],
			['regex', 'corpus.parseMs', 1]
		]);
		const busy = harness({ time: () => 100, busy: () => true });
		await run(options(busy.out), busy.seams);
		expect(readNoiseHistory(busy.seams.history!)).toEqual([]);
		const moved = harness({ time: () => 100 });
		await run(options(moved.out), {
			...moved.seams,
			sameFingerprint: () => {
				throw new Error('moved');
			}
		});
		expect(readNoiseHistory(moved.seams.history!)).toEqual([]);
	});

	it('records the commit of a version naming the master reference', async () => {
		const h = harness({ time: () => 100 });
		const seams: PairedSeams = { ...h.seams, reference: () => ({ tree: '/t/reference', commit: 'abc123' }) };
		expect(await run(options(h.out, { versions: ['master=reference', 'feature=/t/feature'] }), seams)).toBe(0);
		expect(h.summary().versions[0]).toEqual({ name: 'master', tree: '/t/reference', storage: 'object', commit: 'abc123' });
		expect(readFileSync(join(h.out, 'summary.md'), 'utf8')).toContain('master is the master reference at abc123.');
	});

	it('runs an A/A control pair before and after the A/B pairs', async () => {
		const h = harness({ time: () => 100 });
		await run(options(h.out), h.seams);
		expect(h.summary().control[0]!.ratios).toHaveLength(2);
	});
});

describe("a paired run's guards", () => {
	const featureOrder = () => {
		const seen = new Map<WorkerRequest, number>();
		return (request: WorkerRequest): number => {
			if (!seen.has(request)) seen.set(request, seen.size + 1);
			return seen.get(request)!;
		};
	};

	it('refuses to run while an addon loader override is set, since every worker would load that one binary', async () => {
		const h = harness({ time: () => 100 });
		vi.stubEnv('NAPI_RS_NATIVE_LIBRARY_PATH', '/tmp/one.node');
		try {
			await expect(run(options(h.out), h.seams)).rejects.toThrow('NAPI_RS_NATIVE_LIBRARY_PATH');
		} finally {
			vi.unstubAllEnvs();
		}
		expect(h.requests).toHaveLength(0);
	});

	it('decides no row that has no noise floor, when the opening control is contaminated and there is no history', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : 100), busy: (read) => read >= 1 && read <= 2 });
		expect(await run(options(h.out), h.seams)).toBe(0);
		const row = h.summary().rows[0]!;
		expect(row.floor).toBeNull();
		expect(row.decision).toBe('inconclusive');
		expect(row.ratios).toHaveLength(3);
	});

	it('decides a row on every pair its series ran, not only the ones that first agreed', async () => {
		const straddle = [1.05, 1.0, 1.04, 1.01, 1.03, 0.99, 1.06, 1.0, 1.02];
		const order = featureOrder();
		const h = harness({
			time: () => 100,
			rows: () => ['corpus.parseMs', 'corpus.renderMs'],
			rowTime: (request, row) => {
				if (!isFeature(request)) return 100;
				const at = order(request);
				return row === 'corpus.parseMs' ? (at <= 3 ? 105 : 100) : 100 * straddle[at - 1]!;
			}
		});
		expect(await run(options(h.out), h.seams)).toBe(0);
		const parse = h.summary().rows.find((row) => row.row === 'corpus.parseMs')!;
		expect(parse.ratios).toHaveLength(9);
		expect(parse.decision).toBe('inconclusive');
	});

	it('runs on for a row that stops agreeing, even when the row that extended its series gives no ratio', async () => {
		const order = featureOrder();
		const h = harness({
			time: () => 100,
			rows: () => ['corpus.parseMs', 'corpus.renderMs'],
			rowTime: (request, row) => {
				if (!isFeature(request)) return 100;
				const at = order(request);
				if (row === 'corpus.parseMs') return at === 4 || at === 5 ? 100 : 105;
				return at === 5 ? 0 : 100 * [1.05, 1.0, 1.04, 1.01][at - 1]!;
			}
		});
		expect(await run(options(h.out), h.seams)).toBe(0);
		expect(h.summary().rows.find((row) => row.row === 'corpus.parseMs')!.ratios).toHaveLength(9);
	});

	it("runs a borrowed floor's slower row on to nine pairs, and stops a faster one at three", async () => {
		const h = harness({ time: (request) => (request.grammar === 'rust' && isFeature(request) ? 110 : 100) });
		expect(await run(options(h.out, { grammars: ['regex', 'rust'] }), h.seams)).toBe(0);
		const rust = h.summary().rows.find((row) => row.grammar === 'rust')!;
		expect(rust.decision).toBe('slower');
		expect(rust.ratios).toHaveLength(9);
		const faster = harness({ time: (request) => (request.grammar === 'rust' && isFeature(request) ? 90 : 100) });
		expect(await run(options(faster.out, { grammars: ['regex', 'rust'] }), faster.seams)).toBe(0);
		const gained = faster.summary().rows.find((row) => row.grammar === 'rust')!;
		expect(gained.decision).toBe('faster');
		expect(gained.ratios).toHaveLength(3);
	});

	it('demotes a row the closing control no longer lets it decide, saying so', async () => {
		let features = 0;
		let closing = 0;
		const h = harness({
			time: (request) => {
				if (isFeature(request)) return (features++, 105);
				if (features < 3) return 100;
				return ++closing === 2 ? 112 : 100;
			}
		});
		expect(await run(options(h.out), h.seams)).toBe(0);
		const row = h.summary().rows[0]!;
		expect(row.ratios).toHaveLength(3);
		expect(row.decision).toBe('inconclusive');
		expect(row.demoted).toBe('slower');
		expect(row.delta).toBeCloseTo(0.12, 10);
		expect(readFileSync(join(h.out, 'summary.md'), 'utf8')).toContain('inconclusive (slower before the closing A/A control)');
	});

	it('keeps a decision the closing control agrees with', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : 100) });
		expect(await run(options(h.out), h.seams)).toBe(0);
		expect(h.summary().rows[0]!.decision).toBe('slower');
		expect(h.summary().rows[0]!.demoted).toBeUndefined();
	});

	it('resolves a relative output root before any fingerprint or worker writes under it', async () => {
		const h = harness({ time: () => 100 });
		const into: string[] = [];
		const fingerprint = (tree: string, at: string): TreeFingerprint => (into.push(at), fingerprintOf(tree));
		expect(await run(options(relative(process.cwd(), h.out)), { ...h.seams, fingerprint })).toBe(0);
		expect(into.length).toBeGreaterThan(0);
		expect(into.every((at) => isAbsolute(at))).toBe(true);
		expect(h.requests.every((request) => isAbsolute(request.out))).toBe(true);
	});

	it("refuses a library run up front when a tree's addons carry more than one engine stamp, naming each", async () => {
		const h = harness({ time: () => 100, rows: () => ['library.oneGrammarRssBytes'] });
		const read: string[] = [];
		const engineStamp = (tree: string, grammar: string): string => (read.push(tree), tree === '/t/feature' && ['scm', 'typescript'].includes(grammar) ? '0.1.0@cc015d42' : '0.1.0@6e1c3e93');
		await expect(run(options(h.out, { kinds: ['library'] }), { ...h.seams, engineStamp })).rejects.toThrow(
			"feature's addons carry 2 engine stamps: 0.1.0@6e1c3e93 (python, regex, rust), 0.1.0@cc015d42 (scm, typescript)"
		);
		expect(h.requests).toHaveLength(0);
		expect(new Set(read)).toEqual(new Set(['/t/master', '/t/feature']));
		const plain = harness({ time: () => 100 });
		const unread = (): string => {
			throw new Error('read a stamp');
		};
		expect(await run(options(plain.out), { ...plain.seams, engineStamp: unread })).toBe(0);
	});

	it('refuses an A/A pair count that is not a positive whole number, and a seed that is not a whole number', async () => {
		const h = harness({ time: () => 100 });
		for (const aa of [0, Number.NaN, -2, 1.5, Number.POSITIVE_INFINITY])
			await expect(run(options(h.out, { versions: ['master=/t/master'], aa }), h.seams)).rejects.toThrow(`--aa takes a positive whole number of pairs, not ${aa}`);
		for (const seed of [Number.NaN, 0.5, Number.POSITIVE_INFINITY]) await expect(run(options(h.out, { seed }), h.seams)).rejects.toThrow(`--seed takes a whole number, not ${seed}`);
		expect(h.requests).toHaveLength(0);
	});

	it("waits for the machine to idle before each pair, then measures anyway, putting the wait on the pair's first receipt", async () => {
		const h = harness({ time: () => 100 });
		const waited: (readonly string[])[] = [];
		const waitIdle = async (trees: readonly string[]) => {
			waited.push(trees);
			return waited.length === 2 ? { reached: false, idle: 60, waitedMs: 60_000 } : { reached: true, idle: 90, waitedMs: 1_000 };
		};
		expect(await run(options(h.out), { ...h.seams, waitIdle })).toBe(0);
		const receipts = h.receipts();
		const paired = receipts.filter((receipt) => receipt.pair >= 0);
		expect(waited).toHaveLength(paired.length / 2);
		expect(waited.every((trees) => trees.join(' ') === '/t/master /t/feature')).toBe(true);
		expect(receipts.filter((receipt) => receipt.pair < 0).every((receipt) => receipt.idleWaitMs === 0)).toBe(true);
		expect(paired.map((receipt) => receipt.idleWaitMs)).toEqual(waited.flatMap((_, at) => [at === 1 ? 60_000 : 1_000, 0]));
	});

	it('sizes the host installs before any worker runs, so a refusal costs no measurement', async () => {
		const h = harness({ time: () => 100, rows: () => ['library.oneGrammarRssBytes'] });
		const installSize = (): number => {
			throw new Error('packages/regex/npm already holds packages');
		};
		await expect(run(options(h.out, { kinds: ['library'] }), { ...h.seams, installSize })).rejects.toThrow('already holds packages');
		expect(h.requests).toHaveLength(0);
	});
});

describe('a finished run decided again', () => {
	const borrowedSlower = async () => {
		const h = harness({ time: (request) => (request.grammar === 'rust' && isFeature(request) ? 110 : 100) });
		expect(await run(options(h.out, { grammars: ['regex', 'rust'] }), h.seams)).toBe(0);
		return h;
	};
	const redecidedInto = (from: string) => {
		const into = mkdtempSync(join(tmpdir(), 'paired-redecided-'));
		const changes = redecide(from, into);
		return { changes, summary: JSON.parse(readFileSync(join(into, 'summary.json'), 'utf8')) as PairedSummary, markdown: readFileSync(join(into, 'summary.md'), 'utf8') };
	};

	it('gives the rows the run gave, from its receipts and results alone', async () => {
		const h = await borrowedSlower();
		copyFileSync(h.seams.history!, join(h.out, 'noise-history.jsonl'));
		const again = redecidedInto(h.out);
		expect(again.changes).toEqual([]);
		expect(again.summary.rows).toEqual(h.summary().rows);
		expect(again.summary.values).toEqual(h.summary().values);
	});

	it('reads the history under the minimum its receipts recorded, one written before the minimum counting as 1', async () => {
		const h = await borrowedSlower();
		const history = readFileSync(h.seams.history!, 'utf8').trim().split('\n').map((line) => ({ ...JSON.parse(line), minimum: 18 }));
		writeFileSync(join(h.out, 'noise-history.jsonl'), history.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
		writeFileSync(join(h.out, 'receipts.json'), JSON.stringify(h.receipts().map((r) => ({ ...r, minimum: 18 }))));
		expect(redecidedInto(h.out).summary.rows).toEqual(h.summary().rows);
		const legacy = h.receipts().map(({ minimum: _, ...r }) => r);
		writeFileSync(join(h.out, 'receipts.json'), JSON.stringify(legacy));
		writeFileSync(join(h.out, 'noise-history.jsonl'), history.map(({ minimum: _, ...entry }) => JSON.stringify(entry)).join('\n') + '\n');
		expect(redecidedInto(h.out).summary.rows).toEqual(h.summary().rows);
	});

	it('takes no noise from a later run that appended to the same history', async () => {
		const h = harness({ time: (request) => (isFeature(request) ? 105 : 100) });
		expect(await run(options(h.out), h.seams)).toBe(0);
		copyFileSync(h.seams.history!, join(h.out, 'noise-history.jsonl'));
		appendNoiseHistory(join(h.out, 'noise-history.jsonl'), Array.from({ length: 20 }, () => ({ at: '2999-01-01', cpu: 'test cpu', grammar: 'regex', row: 'corpus.parseMs', ratio: 1.2 })));
		expect(redecidedInto(h.out).changes).toEqual([]);
	});

	it('finds its raw results when a directory above the run is itself called results', async () => {
		const h = await borrowedSlower();
		writeFileSync(join(h.out, 'receipts.json'), JSON.stringify(h.receipts().map((r) => ({ ...r, result: `/build/results${r.result}` }))));
		expect(redecidedInto(h.out).changes).toEqual([]);
	});

	it('refuses a pair with one side missing, a row no receipt holds, and writing over the run it reads', async () => {
		const h = await borrowedSlower();
		const all = h.receipts();
		const keep = (receipts: readonly Receipt[]) => writeFileSync(join(h.out, 'receipts.json'), JSON.stringify(receipts));
		keep(all.filter((r) => r.aa || r.pair !== 1 || r.grammar !== 'rust' || r.version !== 'feature'));
		expect(() => redecidedInto(h.out)).toThrow('pair 1 of corpus rust in feature/master has one side');
		keep(all.filter((r) => r.aa || r.grammar !== 'rust'));
		expect(() => redecidedInto(h.out)).toThrow('no receipt holds');
		keep(all);
		expect(() => redecide(h.out, h.out)).toThrow('the run it reads');
	});

	it('does not call a borrowed row slower when its series stopped short of nine pairs', async () => {
		const h = await borrowedSlower();
		copyFileSync(h.seams.history!, join(h.out, 'noise-history.jsonl'));
		writeFileSync(join(h.out, 'receipts.json'), JSON.stringify(h.receipts().filter((r) => r.aa || r.grammar !== 'rust' || r.pair < 3)));
		const again = redecidedInto(h.out);
		expect(again.summary.rows.find((row) => row.grammar === 'rust')!.decision).toBe('inconclusive');
		expect(again.changes).toEqual([{ versus: 'feature/master', grammar: 'rust', row: 'corpus.parseMs', from: 'slower', fromPairs: 9, to: 'inconclusive', toPairs: 3 }]);
		expect(again.markdown).toContain('| rust | corpus.parseMs | feature/master | slower | 9 | inconclusive | 3 |');
	});
});

describe("a paired run's batch counts", () => {
	const countsOf = (h: ReturnType<typeof harness>, grammar: string) => [...new Set(h.receipts().filter((r) => r.kind === 'built' && r.grammar === grammar && r.pair >= 0).map((r) => r.count))];
	const builtOptions = (out: string) => options(out, { kinds: ['built' as const], grammars: ['typescript', 'regex'] });

	it('run a typescript built worker at least 18 batches, and leave every other grammar at its calibrated count', async () => {
		const h = harness({ time: () => 100, count: () => 5 });
		expect(await run(builtOptions(h.out), h.seams)).toBe(0);
		expect(countsOf(h, 'typescript')).toEqual([18]);
		expect(countsOf(h, 'regex')).toEqual([5]);
	});

	it('keep a typescript built count the calibration gave above 18', async () => {
		const h = harness({ time: () => 100, count: () => 30 });
		expect(await run(builtOptions(h.out), h.seams)).toBe(0);
		expect(countsOf(h, 'typescript')).toEqual([30]);
	});
});

describe("a paired run's rebuilt rows", () => {
	const rebuiltOptions = (out: string, storage: 'arena' | 'object') => options(out, { versions: [`master=/t/master@${storage}`, `feature=/t/feature@${storage}`], grammars: ['rust'], kinds: ['rebuilt-flat' as const] });
	const ceiling = REBUILT_CEILINGS['rebuilt-flat']!.arenaChunkBytes!;
	const exitOf = async (h: ReturnType<typeof harness>, storage: 'arena' | 'object') => {
		const spy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
		try {
			return await run(rebuiltOptions(h.out, storage), h.seams);
		} finally {
			spy.mockRestore();
		}
	};

	it('pass within the ceiling, and fail over it', async () => {
		const within = harness({ time: () => 100, rows: () => ['rebuilt-flat.arenaChunkBytes'], rowTime: () => ceiling });
		expect(await exitOf(within, 'arena')).toBe(0);
		expect(within.summary().arena).toMatchObject([{ kind: 'rebuilt-flat', version: 'master', overCeiling: false }, { kind: 'rebuilt-flat', version: 'feature', overCeiling: false }]);
		const over = harness({ time: () => 100, rows: () => ['rebuilt-flat.arenaChunkBytes'], rowTime: (request) => (isFeature(request) ? ceiling + 1 : ceiling) });
		expect(await exitOf(over, 'arena')).toBe(1);
	});

	it('hold only the versions --ceilings names, so a base measured before a ceiling came down does not fail the run', async () => {
		const lowered = { time: () => 100, rows: () => ['rebuilt-flat.arenaChunkBytes'], rowTime: (request: WorkerRequest) => (isFeature(request) ? ceiling : ceiling + 1) };
		expect(await exitOf(harness(lowered), 'arena')).toBe(1);
		const h = harness(lowered);
		expect(await run({ ...rebuiltOptions(h.out, 'arena'), ceilings: ['feature'] }, h.seams)).toBe(0);
		expect(h.summary().arena).toMatchObject([
			{ version: 'master', judged: false, overCeiling: true },
			{ version: 'feature', judged: true, overCeiling: false }
		]);
		await expect(run({ ...rebuiltOptions(harness(lowered).out, 'arena'), ceilings: ['nobody'] }, h.seams)).rejects.toThrow('--ceilings nobody names no measured arena version');
	});

	it('fail a reference that reads no figure, though no ceiling holds it', async () => {
		const h = harness({ time: () => 100, rows: (request) => (isFeature(request) ? ['rebuilt-flat.heapUsedBytes', 'rebuilt-flat.arenaChunkBytes'] : ['rebuilt-flat.heapUsedBytes']), rowTime: () => ceiling });
		const spy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
		try {
			expect(await run({ ...rebuiltOptions(h.out, 'arena'), ceilings: ['feature'] }, h.seams)).toBe(1);
			expect(h.summary().arena).toMatchObject([
				{ version: 'master', judged: false, unread: true },
				{ version: 'feature', judged: true, unread: false }
			]);
		} finally {
			spy.mockRestore();
		}
	});

	it('refuse a ceiling on an object version, which would leave the arena version beside it unjudged', async () => {
		const h = harness({ time: () => 100 });
		const mixed = { ...rebuiltOptions(h.out, 'arena'), versions: ['master=/t/master', 'feature=/t/feature@arena'], ceilings: ['master'] };
		await expect(run(mixed, h.seams)).rejects.toThrow('--ceilings master names no measured arena version');
	});

	it('refuse, in an A/A run, a ceiling on a version the run does not measure', async () => {
		const h = harness({ time: () => 100 });
		await expect(run({ ...rebuiltOptions(h.out, 'arena'), aa: 1, ceilings: ['feature'] }, h.seams)).rejects.toThrow('--ceilings feature names no measured arena version');
	});

	it.each([
		['with no memory readings', { arena: [], rebuilt: [] }, false],
		['with memory readings it cannot show', { arena: [], rebuilt: [{ kind: 'rebuilt-flat', bytes: 9, ceiling: 1, overCeiling: true }] }, true]
	])('are decided again from a summary an earlier runner wrote %s', async (_, earlier, noted) => {
		const h = harness({ time: () => 100, rows: () => ['rebuilt-flat.arenaChunkBytes'], rowTime: () => ceiling });
		expect(await exitOf(h, 'arena')).toBe(0);
		writeFileSync(join(h.out, 'summary.json'), JSON.stringify({ ...h.summary(), ...earlier }));
		const into = mkdtempSync(join(tmpdir(), 'paired-redecided-'));
		redecide(h.out, into);
		const markdown = readFileSync(join(into, 'summary.md'), 'utf8');
		expect(markdown.includes(`recorded by an earlier runner and stand as written in ${join(h.out, 'summary.md')}`)).toBe(noted);
		expect(markdown).not.toContain('undefined');
		expect(JSON.parse(readFileSync(join(into, 'summary.json'), 'utf8'))).toMatchObject(earlier);
	});

	it('fail an arena worker that reads no figure, and let an object worker omit it', async () => {
		const none = { time: () => 100, rows: () => ['rebuilt-flat.heapUsedBytes'] };
		const arena = harness(none);
		expect(await exitOf(arena, 'arena')).toBe(1);
		expect(arena.summary().arena).toMatchObject([{ unread: true }, { unread: true }]);
		expect(await exitOf(harness(none), 'object')).toBe(0);
	});
});

