import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stableGrammars } from '@sittir/codegen/grammars';
import { measureBuilt } from '../built.ts';
import { holdPeers as holdPeerWork } from './hold-peers.ts';
import { CALLS_MODES, CALLS_WARMUP_MS, CALLS_WINDOW_MS, callsTable, type CallsRequest, type CallsResult, type CallsRun } from './paired-calls.ts';
import { conditionsReader, contamination, waitIdle, type Conditions, type IdleWait } from './paired-conditions.ts';
import {
	builtProfile,
	distinctTrees,
	fingerprint,
	gateVersions,
	parseVersion,
	sameFingerprint,
	type BuildPath,
	type NativeProfile,
	type ReferenceTree,
	type TreeFingerprint,
	type Version
} from './paired-gate.ts';
import { resolveReference } from './paired-reference.ts';
import {
	PAIRS_MAX,
	PAIRS_START,
	decideFinal,
	decidePairs,
	effectiveDelta,
	morePairs,
	noiseFloor,
	bootstrapMedianRange,
	type Decision,
	type Range
} from './paired-statistics.ts';
import { appendNoiseHistory, noiseHistoryPath, readNoiseHistory, rowFloor, type NoiseEntry } from './paired-history.ts';
import { judgeIdentity, type IdentityRun, type IdentityVerdict } from './paired-identity.ts';
import { parsePerf, pinnedCpus, runCapped, thisHost, workerCommand, type Counters, type Host, type Launch } from './paired-launch.ts';
import { hostAddonStamp, hostInstallSize } from '../native-pack.ts';
import { arenaReadings, arenaSection, type ArenaMeasurement, type ArenaReading } from './paired-memory.ts';
import { KINDS, grammarsOf, rowName, selectedKinds, type WorkerKind } from './paired-kinds.ts';
import { TRAJECTORY_BATCHES, WARMUP_MS, type BatchReading, type WorkerRequest, type WorkerResult } from './paired-worker.ts';
import { kindsOfRows } from './paired-workloads.ts';
import { median } from './storage-common.ts';

export interface PairedOptions {
	readonly versions: readonly string[];
	readonly versus?: readonly string[];
	readonly grammars?: readonly string[];
	readonly kinds?: readonly string[];
	readonly rows?: readonly string[];
	readonly gc?: boolean;
	readonly aa?: number;
	readonly identity?: string;
	readonly profile?: NativeProfile;
	readonly output: string;
	readonly holdPeers?: boolean;
	readonly cpus?: string;
	readonly diagnose?: boolean;
	readonly cpuProfile?: readonly string[];
	readonly calls?: readonly string[];
	readonly trajectory?: readonly string[];
	readonly seed?: number;
}

export interface PairedSeams {
	readonly spawnWorker?: (request: WorkerRequest, launch: Launch) => Promise<WorkerResult>;
	readonly spawnCalls?: (request: CallsRequest, launch: Launch) => Promise<CallsResult>;
	readonly host?: Host;
	readonly history?: string;
	readonly readConditions?: () => Promise<Conditions>;
	readonly gate?: (versions: readonly Version[], grammars: readonly string[], profile: NativeProfile) => Promise<BuildPath>;
	readonly fingerprint?: (tree: string, into: string) => TreeFingerprint;
	readonly sameFingerprint?: (before: string, after: string) => void;
	readonly harness?: () => void;
	readonly reference?: () => ReferenceTree;
	readonly installSize?: (tree: string, grammar: string) => number;
	readonly engineStamp?: (tree: string, grammar: string) => string;
	readonly waitIdle?: (trees: readonly string[]) => Promise<IdleWait>;
}

export interface Receipt {
	readonly version: string;
	readonly versus: string | null;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly pair: number;
	readonly aa: boolean;
	readonly order: 0 | 1;
	readonly count: number;
	readonly start: string;
	readonly end: string;
	readonly idleWaitMs: number;
	readonly before: Conditions;
	readonly after: Conditions;
	readonly contaminated: readonly string[];
	readonly cpus: string | null;
	readonly peakRssBytes: number;
	readonly result: string;
}

export type RowDecision = Decision | 'larger' | 'smaller';

export interface RowSummary {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly row: string;
	readonly versus: string;
	readonly unit: 'ms' | 'bytes';
	readonly base: number | null;
	readonly other: number | null;
	readonly ratios: readonly number[];
	readonly median: number | null;
	readonly range: Range | null;
	readonly floor: number | null;
	readonly delta: number;
	readonly decision: RowDecision;
	readonly demoted?: RowDecision;
}

export interface ControlSummary {
	readonly version: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly row: string;
	readonly ratios: readonly number[];
	readonly contaminatedRatios: readonly number[];
	readonly floor: number | null;
}

export interface Diagnostic extends Counters {
	readonly version: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly count: number;
	readonly cpus: string | null;
	readonly over: 'process' | 'window';
	readonly unsupported: readonly string[];
	readonly result: string | null;
}

export interface PairedSummary {
	readonly cpu: string;
	readonly node: string;
	readonly v8: string;
	readonly profile: NativeProfile;
	readonly cpus: string | null;
	readonly buildPath: BuildPath;
	readonly versions: readonly Version[];
	readonly trees: readonly { readonly version: string; readonly fingerprint: TreeFingerprint; readonly installBytes?: Readonly<Record<string, number>> }[];
	readonly rows: readonly RowSummary[];
	readonly values: readonly { readonly kind: WorkerKind; readonly grammar: string; readonly row: string; readonly version: string; readonly unit: RowSummary['unit']; readonly value: number }[];
	readonly control: readonly ControlSummary[];
	readonly contaminated: readonly { readonly kind: WorkerKind; readonly grammar: string; readonly versus: string; readonly reasons: readonly string[] }[];
	readonly identity: Omit<IdentityVerdict, 'mismatches'>;
	readonly mismatches: IdentityVerdict['mismatches'];
	readonly diagnostics: readonly Diagnostic[];
	readonly peaks: readonly { readonly kind: WorkerKind; readonly grammar: string; readonly version: string; readonly bytes: number }[];
	readonly profiles: readonly { readonly version: string; readonly kind: WorkerKind; readonly grammar: string; readonly at: string }[];
	readonly trajectories: readonly TrajectorySummary[];
	readonly calls: readonly CallsRun[];
	readonly arena: readonly ArenaReading[];
	readonly moved: readonly string[];
}

export interface TrajectorySummary {
	readonly version: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly at: string;
	readonly batches: number;
	readonly first: BatchReading;
	readonly last: BatchReading;
	readonly peakRssBytes: number;
	readonly gcPerBatch: Readonly<Record<string, { readonly n: number; readonly ms: number }>>;
}

function gcPerBatch(readings: readonly BatchReading[]): TrajectorySummary['gcPerBatch'] {
	const sums = new Map<string, { n: number; ms: number }>();
	for (const reading of readings)
		for (const [kind, { n, ms }] of Object.entries(reading.gc)) {
			const sum = sums.get(kind) ?? { n: 0, ms: 0 };
			sum.n += n;
			sum.ms += ms;
			sums.set(kind, sum);
		}
	return Object.fromEntries([...sums].map(([kind, { n, ms }]) => [kind, { n: n / readings.length, ms: ms / readings.length }]));
}

const WORKER = fileURLToPath(new URL('./paired-worker.js', import.meta.url));

const CALLS_WORKER = fileURLToPath(new URL('./paired-calls.js', import.meta.url));

const MiB = 2 ** 20;

async function runWorker<T>(script: string, request: { readonly tree: string; readonly out: string }, launch: Launch): Promise<T> {
	const ran = await runCapped(workerCommand(process.execPath, ['--expose-gc', script, JSON.stringify(request)], launch), { cwd: request.tree, env: { ...process.env, NODE_ENV: 'production' } }, launch.rssCap);
	if (ran.killedAt !== null) throw new Error(`its resident set reached ${Math.round(ran.killedAt / MiB)} MiB, past the cap of ${Math.round(launch.rssCap / MiB)} MiB, half the machine's memory; killed`);
	if (ran.code !== 0) throw new Error(`it exited ${ran.code ?? ran.signal}: ${ran.stderr.trim()}`);
	return JSON.parse(readFileSync(request.out, 'utf8')) as T;
}

const spawnWorker = (request: WorkerRequest, launch: Launch): Promise<WorkerResult> => runWorker(WORKER, request, launch);

const spawnCalls = (request: CallsRequest, launch: Launch): Promise<CallsResult> => runWorker(CALLS_WORKER, request, launch);

interface RowValues {
	readonly base: number;
	readonly other: number;
}

const valuesOf = (base: WorkerResult, other: WorkerResult, keep: (row: string) => boolean): Map<string, RowValues> =>
	new Map(
		Object.keys(base.rows)
			.filter(keep)
			.map((row) => [row, { base: median(base.rows[row]!), other: median(other.rows[row] ?? []) }])
	);

const ratioOf = ({ base, other }: RowValues): number | null => (base > 0 && other > 0 ? other / base : null);

const medianOrNull = (values: readonly number[]): number | null => (values.length ? median(values) : null);

interface Comparison {
	readonly name: string;
	readonly other: Version;
	readonly base: Version;
}

function comparisonsOf(versions: readonly Version[], named: readonly string[] | undefined): Comparison[] {
	const byName = new Map(versions.map((version) => [version.name, version]));
	const specs = named?.length ? named : versions.slice(1).map((version) => `${version.name}/${versions[0]!.name}`);
	const comparisons = specs.map((spec, at): Comparison => {
		const parts = spec.split('/');
		if (parts.length !== 2 || parts[0] === parts[1]) throw new Error(`--versus takes <other>/<base>, two measured versions, not ${spec}`);
		const [other, base] = parts.map((name) => byName.get(name));
		if (other === undefined || base === undefined) throw new Error(`--versus ${spec} names a version not measured`);
		if (specs.indexOf(spec) !== at) throw new Error(`--versus names ${spec} twice`);
		return { name: spec, other, base };
	});
	const unused = comparisons.length ? versions.find((version) => !comparisons.some(({ other, base }) => other === version || base === version)) : undefined;
	if (unused !== undefined) throw new Error(`${unused.name} is in no --versus comparison`);
	return comparisons;
}

interface Slot {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly count: number | null;
	readonly pair: number;
	readonly aa: boolean;
	readonly versus: string | null;
}

const worded = (kind: WorkerKind, decision: Decision): RowDecision =>
	KINDS[kind].unit === 'ms' ? decision : decision === 'slower' ? 'larger' : decision === 'faster' ? 'smaller' : decision;

export async function run(options: PairedOptions, seams: PairedSeams = {}): Promise<number> {
	(seams.harness ?? (() => measureBuilt('paired-refs', [])))();
	const overrides = Object.keys(process.env).filter((name) => name.startsWith('NAPI_RS_'));
	if (overrides.length) throw new Error(`unset ${overrides.join(', ')}: the addon loader honours it in every worker, so no version would load its own tree's addon`);
	const versions = options.versions.map((spec) => parseVersion(spec, seams.reference ?? resolveReference));
	if (!versions.length) throw new Error('paired-refs needs at least one version');
	const names = new Set(versions.map((version) => version.name));
	if (names.size !== versions.length) throw new Error('every version needs its own name');
	const base = versions[0]!;
	const identity = options.identity ?? base.name;
	if (!(options.aa === undefined ? names.has(identity) : identity === base.name)) throw new Error(`--identity ${identity} names no measured version`);
	if (options.aa !== undefined && options.versus?.length) throw new Error('an A/A run (--aa) takes no --versus');
	if (options.aa !== undefined && !(Number.isSafeInteger(options.aa) && options.aa > 0)) throw new Error(`--aa takes a positive whole number of pairs, not ${options.aa}`);
	if (options.seed !== undefined && !Number.isSafeInteger(options.seed)) throw new Error(`--seed takes a whole number, not ${options.seed}`);
	const comparisons = options.aa === undefined ? comparisonsOf(versions, options.versus) : [];
	if (options.aa === undefined && !comparisons.length) throw new Error('an A/B run needs a second version; an A/A run takes --aa <pairs>');
	const bases = options.aa === undefined ? [...new Set(comparisons.map((comparison) => comparison.base))] : [base];
	const grammars = options.grammars?.length ? [...options.grammars] : [...stableGrammars()];
	const named = options.rows?.length ? options.rows : undefined;
	if (named !== undefined && options.kinds?.length) throw new Error('take --rows or --kinds, not both');
	const gc = options.gc ?? named?.includes('matchedPipelineMs') ?? false;
	const kinds = named === undefined ? selectedKinds(options.kinds, gc) : await kindsOfRows(named);
	const planned = kinds.flatMap((kind) => grammarsOf(kind, grammars).map((grammar) => ({ kind, grammar })));
	const unmeasured = options.kinds?.length || named !== undefined ? kinds.find((kind) => !grammarsOf(kind, grammars).length) : undefined;
	if (unmeasured !== undefined) throw new Error(`${unmeasured} measures ${KINDS[unmeasured].grammar} alone, which --grammars leaves out`);
	if (!planned.length) throw new Error('nothing to measure');
	const controls = planned.filter((entry, at) => planned.findIndex((other) => other.kind === entry.kind) === at);
	for (const [flag, named] of [
		['--cpu-profile', options.cpuProfile],
		['--trajectory', options.trajectory],
		['--calls', options.calls]
	] as const) {
		const unmeasured = named?.find((grammar) => !grammars.includes(grammar));
		if (unmeasured !== undefined) throw new Error(`${flag} ${unmeasured} names a grammar the run does not measure`);
	}
	const host = seams.host ?? thisHost;
	const launch: Launch = { cpus: pinnedCpus(options.cpus, host), rssCap: host.memory / 2 };
	const profile = options.profile ?? (await builtProfile(base.tree, grammars[0]!));
	const seed = options.seed ?? 1;
	const out = resolve(options.output);
	mkdirSync(join(out, 'results'), { recursive: true });
	const resultOf = (label: string, at: Slot, order: 0 | 1): string => {
		const group = join(out, 'results', at.versus === null ? (at.pair < 0 ? 'calibration' : 'aa') : at.versus.replace('/', '-vs-'));
		mkdirSync(group, { recursive: true });
		return join(group, `${at.kind}-${at.grammar}-${label}-${at.pair}-${order}.json`);
	};
	const buildPath = await (seams.gate ?? ((v, g, p) => gateVersions(v, g, p)))(versions, grammars, profile);
	const trees = distinctTrees(versions);
	const fingerprints = trees.map((version) => ({ version: version.name, fingerprint: (seams.fingerprint ?? fingerprint)(version.tree, join(out, `before-${version.name}.json`)) }));
	const installed = kinds.includes('library') ? grammarsOf('library', grammars) : [];
	const installSize = seams.installSize ?? ((tree: string, grammar: string) => hostInstallSize(tree, grammar).bytes);
	const installBytes = new Map(trees.map((version) => [version.name, Object.fromEntries(installed.map((grammar) => [grammar, installSize(version.tree, grammar)]))]));
	if (kinds.includes('library'))
		for (const version of trees) {
			const stamps = new Map<string, string[]>();
			for (const grammar of stableGrammars()) {
				const stamp = (seams.engineStamp ?? hostAddonStamp)(version.tree, grammar);
				stamps.set(stamp, [...(stamps.get(stamp) ?? []), grammar]);
			}
			if (stamps.size > 1)
				throw new Error(
					`${version.name}'s addons carry ${stamps.size} engine stamps: ${[...stamps].map(([stamp, built]) => `${stamp} (${built.join(', ')})`).join(', ')}; the library worker loads every grammar's addon into one process, which maps one engine`
				);
		}

	const conditions = seams.readConditions ?? conditionsReader();
	const idleBefore = seams.waitIdle ?? waitIdle;
	const spawn = seams.spawnWorker ?? spawnWorker;
	const receipts: Receipt[] = [];
	const runs: IdentityRun[] = [];
	const peaks = new Map<string, { kind: WorkerKind; grammar: string; version: string; bytes: number[] }>();
	let last: Conditions | undefined;
	let machine: Pick<WorkerResult, 'cpuModel' | 'node' | 'v8'> | undefined;
	const keep = (kind: WorkerKind, row: string): boolean => named === undefined || named.includes(rowName(kind, row));
	const arenaMeasured: ArenaMeasurement[] = [];
	const requestOf = (version: Version, kind: WorkerKind, grammar: string, count: number | null, at: string): WorkerRequest => ({
		tree: version.tree,
		kind,
		grammar,
		storage: version.storage,
		gc,
		warmupMs: WARMUP_MS,
		count,
		out: at,
		...(named !== undefined && { rows: named })
	});

	const nameFailure = <T>(worker: string, ran: Promise<T>): Promise<T> =>
		ran.catch((error: unknown) => {
			throw new Error(`${worker}: ${error instanceof Error ? error.message : String(error)}`);
		});
	const launched = (label: string, request: WorkerRequest, using: Launch): Promise<WorkerResult> => nameFailure(`the ${request.kind} worker of ${label} on ${request.grammar}`, spawn(request, using));
	const work = async (version: Version, label: string, at: Slot, order: 0 | 1, idleWaitMs = 0) => {
		const { kind, grammar, count, pair, aa, versus } = at;
		const before = last ?? (await conditions());
		const result = resultOf(label, at, order);
		const start = new Date().toISOString();
		const measured = await launched(label, requestOf(version, kind, grammar, count, result), launch);
		const end = new Date().toISOString();
		const after = await conditions();
		last = after;
		const reasons = [...new Set([...contamination(before), ...contamination(after)])];
		receipts.push({ version: label, versus, kind, grammar, pair, aa, order, count: measured.count, start, end, idleWaitMs, before, after, contaminated: reasons, cpus: launch.cpus, peakRssBytes: measured.peakRssBytes, result });
		const peak = `${kind} ${grammar} ${version.name}`;
		peaks.set(peak, { kind, grammar, version: version.name, bytes: [...(peaks.get(peak)?.bytes ?? []), measured.peakRssBytes] });
		writeFileSync(join(out, 'receipts.json'), JSON.stringify(receipts, null, 2) + '\n');
		machine ??= measured;
		runs.push({ version: version.name, kind, grammar, byEntry: measured.byEntry, facts: measured.facts, inputs: measured.inputs });
		if (KINDS[kind].held !== undefined) arenaMeasured.push({ kind, grammar, version: version.name, rows: measured.rows, sourceBytes: Number(measured.facts['sourceBytes']) });
		return { measured, reasons };
	};

	const pairOf = async (against: Version, other: Version, at: Slot) => {
		const order: 0 | 1 = (at.pair % 2) as 0 | 1;
		const [baseLabel, otherLabel] = at.aa ? [`${against.name}-a`, `${against.name}-b`] : [against.name, other.name];
		const { waitedMs } = await idleBefore(trees.map((version) => version.tree));
		last = undefined;
		const first = order === 0 ? await work(against, baseLabel, at, 0, waitedMs) : undefined;
		const second = await work(other, otherLabel, at, order === 0 ? 1 : 0, first === undefined ? waitedMs : 0);
		const baseRun = first ?? (await work(against, baseLabel, at, 1));
		return { values: valuesOf(baseRun.measured, second.measured, (row) => keep(at.kind, row)), reasons: [...new Set([...baseRun.reasons, ...second.reasons])] };
	};

	const rows: RowSummary[] = [];
	const control: ControlSummary[] = [];
	const contaminated: PairedSummary['contaminated'][number][] = [];
	const historyPath = seams.history ?? noiseHistoryPath(out);
	const earlier = readNoiseHistory(historyPath);
	const measuredNoise: NoiseEntry[] = [];
	const versionValues = new Map<string, { kind: WorkerKind; grammar: string; row: string; version: string; unit: RowSummary['unit']; values: number[] }>();
	const addValues = (kind: WorkerKind, grammar: string, row: string, version: Version, values: readonly number[]) => {
		const key = `${kind} ${grammar} ${row} ${version.name}`;
		const entry = versionValues.get(key) ?? { kind, grammar, row, version: version.name, unit: KINDS[kind].unit, values: [] };
		entry.values.push(...values);
		versionValues.set(key, entry);
	};
	const controlRatios = new Map<string, { version: string; kind: WorkerKind; grammar: string; row: string; ratios: number[]; contaminatedRatios: number[] }>();
	const addControl = (version: Version, kind: WorkerKind, grammar: string, values: Map<string, RowValues>, dirty: boolean) => {
		for (const [row, pairValues] of values) {
			const ratio = ratioOf(pairValues);
			if (ratio === null) continue;
			const key = `${version.name} ${kind} ${grammar} ${row}`;
			const entry = controlRatios.get(key) ?? { version: version.name, kind, grammar, row, ratios: [], contaminatedRatios: [] };
			(dirty ? entry.contaminatedRatios : entry.ratios).push(ratio);
			if (!dirty) measuredNoise.push({ at: new Date().toISOString(), cpu: machine?.cpuModel ?? 'unknown', grammar, row, ratio });
			controlRatios.set(key, entry);
		}
	};
	const floorOf = (kind: WorkerKind, grammar: string, row: string): number | null => {
		const history = [...earlier, ...measuredNoise];
		return rowFloor(history, grammar, row) ?? rowFloor(history, controls.find((entry) => entry.kind === kind)!.grammar, row);
	};
	const judged = (ratios: readonly number[], delta: number): Decision => {
		const decision = decidePairs(ratios, delta);
		return decision !== 'inconclusive' || ratios.length < PAIRS_MAX ? decision : decideFinal(ratios, delta, seed);
	};
	const recheck = (row: RowSummary): RowSummary => {
		if (row.decision === 'inconclusive' || row.decision === 'contaminated') return row;
		const floor = floorOf(row.kind, row.grammar, row.row);
		const delta = effectiveDelta(floor);
		return worded(row.kind, judged(row.ratios, delta)) === row.decision ? row : { ...row, floor, delta, decision: 'inconclusive', demoted: row.decision };
	};
	const series = async (kind: WorkerKind, grammar: string, comparison: Comparison, count: number): Promise<RowSummary[]> => {
		const clean = new Map<string, { base: number[]; other: number[]; ratios: number[] }>();
		const seenRows = new Set<string>();
		const unrated = new Set<string>();
		const decided = new Map<string, Decision>();
		const floored = (row: string) => floorOf(kind, grammar, row) !== null;
		const deltaOf = (row: string) => effectiveDelta(floorOf(kind, grammar, row));
		let pairs = 0;
		let target = PAIRS_START;
		let dirty = 0;
		let reasonsSeen: string[] = [];
		let pair = 0;
		while (pairs < target) {
			const { values, reasons } = await pairOf(comparison.base, comparison.other, { kind, grammar, count, pair: pair++, aa: false, versus: comparison.name });
			for (const row of values.keys()) seenRows.add(row);
			if (reasons.length) {
				reasonsSeen = [...new Set([...reasonsSeen, ...reasons])];
				if (++dirty > 1) break;
				continue;
			}
			pairs++;
			for (const [row, pairValues] of values) {
				if (decided.has(row)) continue;
				const entry = clean.get(row) ?? { base: [], other: [], ratios: [] };
				entry.base.push(pairValues.base);
				entry.other.push(pairValues.other);
				const ratio = ratioOf(pairValues);
				if (ratio === null) unrated.add(row);
				else entry.ratios.push(ratio);
				clean.set(row, entry);
			}
			if (pairs < target) continue;
			const rated = [...clean].filter(([row]) => !unrated.has(row) && floored(row));
			for (const [row, { ratios }] of rated) if (!decided.has(row) && decidePairs(ratios, deltaOf(row)) !== 'inconclusive') decided.set(row, decidePairs(ratios, deltaOf(row)));
			target += rated.some(([row]) => !decided.has(row)) ? morePairs(pairs, 'inconclusive') : 0;
		}
		if (dirty > 1) contaminated.push({ kind, grammar, versus: comparison.name, reasons: reasonsSeen });
		for (const [row, entry] of clean) {
			addValues(kind, grammar, row, comparison.base, entry.base);
			addValues(kind, grammar, row, comparison.other, entry.other);
		}
		return [...seenRows].map((row) => {
			const entry = clean.get(row) ?? { base: [], other: [], ratios: [] };
			const rated = !unrated.has(row) && entry.ratios.length > 0 && floored(row);
			const final: Decision = rated ? judged(entry.ratios, deltaOf(row)) : 'inconclusive';
			return {
				kind,
				grammar,
				row,
				versus: comparison.name,
				unit: KINDS[kind].unit,
				base: medianOrNull(entry.base),
				other: medianOrNull(entry.other),
				ratios: entry.ratios,
				median: medianOrNull(entry.ratios),
				range: entry.ratios.length ? bootstrapMedianRange(entry.ratios, seed) : null,
				floor: floorOf(kind, grammar, row),
				delta: deltaOf(row),
				decision: worded(kind, dirty > 1 ? 'contaminated' : final)
			};
		});
	};
	const diagnostics: Diagnostic[] = [];
	const profiles: PairedSummary['profiles'][number][] = [];
	const trajectories: TrajectorySummary[] = [];
	const callsRuns: CallsRun[] = [];
	const measuredVersions = options.aa === undefined ? versions : [base];
	const diagnose = async (version: Version, kind: WorkerKind, grammar: string, count: number): Promise<Diagnostic> => {
		const at = join(out, 'results', `diagnose-${kind}-${grammar}-${version.name}`);
		const entry = { version: version.name, kind, grammar, count, cpus: launch.cpus };
		const request = requestOf(version, kind, grammar, count, `${at}.json`);
		if (host.platform !== 'linux') {
			const { contextSwitches } = await launched(version.name, request, launch);
			return {
				...entry,
				over: 'window',
				instructions: null,
				contextSwitches: contextSwitches.voluntary + contextSwitches.involuntary,
				unsupported: ['instructions retired need root here'],
				result: request.out
			};
		}
		const failure = host.perf();
		if (failure !== null) return { ...entry, over: 'process', instructions: null, contextSwitches: null, unsupported: [failure], result: null };
		const perfOutput = `${at}.perf.csv`;
		await launched(version.name, request, { ...launch, perfOutput });
		const counters = parsePerf(readFileSync(perfOutput, 'utf8'));
		const unsupported = Object.entries(counters)
			.filter(([, value]) => value === null)
			.map(([name]) => `perf counted no ${name}`);
		return { ...entry, over: 'process', ...counters, unsupported, result: request.out };
	};
	let hold: ReturnType<typeof holdPeerWork> extends Promise<infer H> ? H | undefined : never;
	try {
		if (options.holdPeers && process.platform === 'darwin') hold = await holdPeerWork({ exclusive: true });
		const counts = new Map<string, number>();
		const reported = new Set<string>();
		for (const calibrated of bases)
			for (const { kind, grammar } of planned)
				if (KINDS[kind].calibrated) {
					const { measured } = await work(calibrated, calibrated.name, { kind, grammar, count: null, pair: -1, aa: false, versus: null }, 0);
					counts.set(`${calibrated.name} ${kind} ${grammar}`, measured.count);
					for (const row of Object.keys(measured.rows)) reported.add(rowName(kind, row));
				}
		for (const { kind } of planned) if (!KINDS[kind].calibrated) for (const row of KINDS[kind].rows ?? []) reported.add(row);
		const unknown = named?.filter((row) => !reported.has(row)) ?? [];
		if (unknown.length) throw new Error(`--rows names no row a calibrated worker reported or an uncalibrated kind declares: ${unknown.join(', ')}`);
		const countOf = (version: Version, kind: WorkerKind, grammar: string) => counts.get(`${version.name} ${kind} ${grammar}`) ?? 1;

		if (options.aa !== undefined) {
			for (const { kind, grammar } of planned)
				for (let pair = 0; pair < options.aa; pair++) {
					const { values, reasons } = await pairOf(base, base, { kind, grammar, count: countOf(base, kind, grammar), pair, aa: true, versus: null });
					addControl(base, kind, grammar, values, reasons.length > 0);
				}
		} else {
			let controlPair = 0;
			const controlRun = async (comparison: Comparison) => {
				for (const { kind, grammar } of controls) {
					const { values, reasons } = await pairOf(comparison.base, comparison.base, {
						kind,
						grammar,
						count: countOf(comparison.base, kind, grammar),
						pair: controlPair,
						aa: true,
						versus: comparison.name
					});
					addControl(comparison.base, kind, grammar, values, reasons.length > 0);
				}
				controlPair++;
			};
			for (const comparison of comparisons) {
				await controlRun(comparison);
				const measured: RowSummary[] = [];
				for (const { kind, grammar } of planned) measured.push(...(await series(kind, grammar, comparison, countOf(comparison.base, kind, grammar))));
				await controlRun(comparison);
				rows.push(...measured.map(recheck));
			}
		}
		const calibratedOn = (version: Version): Version => (bases.includes(version) ? version : comparisons.find((comparison) => comparison.other === version)!.base);
		if (options.diagnose)
			for (const { kind, grammar } of planned)
				for (const version of measuredVersions) {
					diagnostics.push(await diagnose(version, kind, grammar, countOf(calibratedOn(version), kind, grammar)));
					writeFileSync(join(out, 'diagnostics.json'), JSON.stringify(diagnostics, null, 2) + '\n');
				}
		if (options.cpuProfile?.length) mkdirSync(join(out, 'profiles'), { recursive: true });
		for (const profiled of options.cpuProfile ?? [])
			for (const { kind, grammar } of planned.filter((entry) => entry.grammar === profiled))
				for (const version of measuredVersions) {
					const at = join(out, 'profiles', `${kind}-${grammar}-${version.name}`);
					await launched(version.name, { ...requestOf(version, kind, grammar, countOf(calibratedOn(version), kind, grammar), `${at}.json`), cpuProfile: `${at}.cpuprofile` }, launch);
					profiles.push({ version: version.name, kind, grammar, at: `${at}.cpuprofile` });
				}
		if (options.trajectory?.length) mkdirSync(join(out, 'trajectories'), { recursive: true });
		for (const traced of options.trajectory ?? [])
			for (const { kind, grammar } of planned.filter((entry) => entry.grammar === traced && KINDS[entry.kind].calibrated))
				for (const version of measuredVersions) {
					const at = join(out, 'trajectories', `${kind}-${grammar}-${version.name}.json`);
					const readings = (await launched(version.name, { ...requestOf(version, kind, grammar, TRAJECTORY_BATCHES, at), trajectory: true }, launch)).trajectory!;
					trajectories.push({
						version: version.name,
						kind,
						grammar,
						at,
						batches: readings.length,
						first: readings[0]!,
						last: readings.at(-1)!,
						peakRssBytes: Math.max(...readings.map((reading) => reading.rssBytes)),
						gcPerBatch: gcPerBatch(readings)
					});
				}
		if (options.calls?.length) mkdirSync(join(out, 'calls'), { recursive: true });
		for (const grammar of options.calls ?? [])
			for (const version of measuredVersions)
				for (const mode of CALLS_MODES) {
					const request: CallsRequest = { tree: version.tree, grammar, storage: version.storage, mode, warmupMs: CALLS_WARMUP_MS, windowMs: CALLS_WINDOW_MS, out: join(out, 'calls', `${grammar}-${version.name}-${mode}.json`) };
					const result = await nameFailure(`the ${mode} calls worker of ${version.name} on ${grammar}`, (seams.spawnCalls ?? spawnCalls)(request, launch));
					callsRuns.push({ version: version.name, grammar, mode, result });
				}
	} catch (error) {
		process.stderr.write(`paired-refs: ${error instanceof Error ? error.message : String(error)}\n`);
		return 2;
	} finally {
		hold?.release();
	}
	for (const entry of controlRatios.values()) control.push({ ...entry, floor: entry.ratios.length ? noiseFloor(entry.ratios) : null });

	const moved: string[] = [];
	for (const version of trees) {
		const before = join(out, `before-${version.name}.json`);
		const after = join(out, `after-${version.name}.json`);
		(seams.fingerprint ?? fingerprint)(version.tree, after);
		try {
			(seams.sameFingerprint ?? sameFingerprint)(before, after);
		} catch {
			moved.push(version.name);
		}
	}
	if (!bases.some((version) => moved.includes(version.name))) appendNoiseHistory(historyPath, measuredNoise);
	const { mismatches, ...verdict } = judgeIdentity(versions, identity, runs);
	const arena = arenaReadings(arenaMeasured);
	const summary: PairedSummary = {
		cpu: machine?.cpuModel ?? 'unknown',
		node: machine?.node ?? process.version,
		v8: machine?.v8 ?? process.versions.v8,
		profile,
		cpus: launch.cpus,
		buildPath,
		versions,
		trees: installed.length ? fingerprints.map((entry) => ({ ...entry, installBytes: installBytes.get(entry.version)! })) : fingerprints,
		rows,
		values: [...versionValues.values()].map(({ values, ...at }) => ({ ...at, value: median(values) })),
		control,
		contaminated,
		identity: verdict,
		mismatches,
		diagnostics,
		peaks: [...peaks.values()].map(({ bytes, ...at }) => ({ ...at, bytes: median(bytes) })),
		profiles,
		trajectories,
		calls: callsRuns,
		arena,
		moved
	};
	writeFileSync(join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
	writeFileSync(join(out, 'summary.md'), summaryMarkdown(summary));
	for (const name of moved) process.stderr.write(`paired-refs: ${name}'s tree changed during the run\n`);
	for (const over of arena.filter((reading) => reading.overCeiling)) process.stderr.write(`paired-refs: ${over.kind} ${over.grammar} of ${over.version}: ${over.row} is over its ceiling\n`);
	return mismatches.length || moved.length || arena.some((reading) => reading.overCeiling) ? 1 : 0;
}

const SHOWN_APART = 10;

const labelled = (kind: WorkerKind, row: string): string => (KINDS[kind].ownSampler === undefined ? row : `${row} (${KINDS[kind].ownSampler})`);

const percent = (ratio: number | null | undefined): string => (ratio == null ? '–' : `×${ratio.toFixed(3)}`);

const amount = (value: number | null, unit: RowSummary['unit']): string =>
	value === null ? '–' : unit === 'ms' ? `${value.toFixed(3)} ms` : `${(value / 2 ** 20).toFixed(3)} MiB`;

const EMPTY_DIFF = createHash('sha256').update('').digest('hex');

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`;

function byGrammar(summary: PairedSummary, unit: RowSummary['unit']): string[] {
	const rows = summary.rows.filter((r) => r.unit === unit);
	if (!rows.length) return [];
	const comparisons = [...new Set(summary.rows.map((r) => r.versus))];
	const versions = summary.versions.map((version) => version.name);
	const keyOf = (r: { readonly kind: WorkerKind; readonly grammar: string; readonly row: string }) => `${r.grammar} | ${labelled(r.kind, r.row)}`;
	const ratio = (key: string, versus: string): string => {
		const r = rows.find((row) => keyOf(row) === key && row.versus === versus);
		return r?.median == null || r.range === null ? '–' : `${percent(r.median)} [${percent(r.range.low)}–${percent(r.range.high)}]`;
	};
	const value = (key: string, version: string): string => amount(summary.values.find((v) => keyOf(v) === key && v.version === version)?.value ?? null, unit);
	const columns = [...comparisons, ...versions];
	return [
		`## ${unit === 'ms' ? 'Times' : 'Memory'} by grammar`,
		'',
		"Each ratio is a comparison's median pair ratio with its bootstrap range; each value is a version's median over its clean pairs in every comparison it ran in.",
		'',
		`| grammar | row | ${columns.join(' | ')} |`,
		`|---|---|${columns.map(() => '---|').join('')}`,
		...[...new Set(rows.map(keyOf))].map((key) => `| ${key} | ${[...comparisons.map((versus) => ratio(key, versus)), ...versions.map((version) => value(key, version))].join(' | ')} |`),
		''
	];
}

export function summaryMarkdown(summary: PairedSummary): string {
	const pinned = summary.cpus === null ? '' : `, workers pinned to CPUs ${summary.cpus}`;
	const { profile, keptUnstrippedCopy, config } = summary.buildPath;
	const lines = [
		`# Paired run`,
		'',
		`${summary.cpu}, node ${summary.node}, V8 ${summary.v8}, ${summary.profile} builds${pinned}.`,
		`Build path: every addon's stamp agrees: profile ${profile}, ${keptUnstrippedCopy ? 'the unstripped copy kept' : 'no unstripped copy'}, one build config of ${plural(Object.keys(config).length, 'file')}.`,
		''
	];
	const references = summary.versions.filter((version) => version.commit !== undefined);
	if (references.length) lines.push(...references.map((version) => `${version.name} is the master reference at ${version.commit}.`), '');
	if (summary.mismatches.length || summary.moved.length) {
		lines.push('## Not like for like', '');
		for (const m of summary.mismatches) {
			const shown = m.apart.slice(0, SHOWN_APART).map(({ entry, key }) => `${entry}: ${key}`);
			if (m.apart.length > SHOWN_APART) shown.push(`and ${m.apart.length - SHOWN_APART} more`);
			lines.push(`- ${m.version}: ${m.kind} ${m.grammar}, ${m.apart.length} apart from ${m.against}: ${shown.join('; ')}`);
		}
		for (const name of summary.moved) lines.push(`- ${name}: its tree changed during the run`);
		lines.push('');
	}
	if (summary.identity.differs.length) {
		const base = summary.versions[0]!.name;
		lines.push(`## Entries where ${summary.identity.version} differs from ${base}`, '', `| version | at ${summary.identity.version} | at ${base} |`, '|---|---|---|');
		for (const h of summary.identity.held) lines.push(`| ${h.version} | ${h.atIdentity} / ${summary.identity.differs.length} | ${h.atBase} / ${summary.identity.differs.length} |`);
		lines.push('', '| grammar | kind | entry | key |', '|---|---|---|---|');
		for (const d of summary.identity.differs) lines.push(`| ${d.grammar} | ${d.kind} | ${d.entry} | ${d.key} |`);
		lines.push('');
	}
	if (summary.rows.length) {
		const sampled = [...new Set(summary.rows.flatMap((r) => KINDS[r.kind].ownSampler ?? []))];
		lines.push('## Rows', '');
		for (const label of sampled)
			lines.push(`A row marked ${label} is measured by each version's own validators, not the runner's, so its ratio moves with a change to the validators as well as to the product; it gates nothing.`, '');
		lines.push('| grammar | row | versus | base | other | pairs | median | range | noise floor | δ | decision |', '|---|---|---|---|---|---|---|---|---|---|---|');
		for (const r of summary.rows)
			lines.push(
				`| ${r.grammar} | ${labelled(r.kind, r.row)} | ${r.versus} | ${amount(r.base, r.unit)} | ${amount(r.other, r.unit)} | ${r.ratios.map(percent).join(' ') || '–'} | ${percent(r.median)} | ${r.range ? `${percent(r.range.low)}–${percent(r.range.high)}` : '–'} | ${r.floor === null ? '–' : `${(r.floor * 100).toFixed(1)}%`} | ${(r.delta * 100).toFixed(1)}% | ${r.demoted ? `${r.decision} (${r.demoted} before the closing A/A control)` : r.decision} |`
			);
		lines.push('');
	}
	lines.push(...byGrammar(summary, 'ms'), ...byGrammar(summary, 'bytes'), ...arenaSection(summary.arena));
	if (summary.control.length) {
		lines.push('## A/A control', '', '| version | grammar | row | clean pairs | contaminated pairs | noise floor |', '|---|---|---|---|---|---|');
		for (const c of summary.control)
			lines.push(
				`| ${c.version} | ${c.grammar} | ${c.row} | ${c.ratios.map(percent).join(' ') || '–'} | ${c.contaminatedRatios.map(percent).join(' ') || '–'} | ${c.floor === null ? '–' : `${(c.floor * 100).toFixed(2)}%`} |`
			);
		lines.push('');
	}
	if (summary.peaks.length) {
		const versions = summary.versions.map((version) => version.name);
		const groups = [...new Set(summary.peaks.map((p) => `${p.grammar} | ${p.kind}`))];
		lines.push('## Peak resident set', '', "Each worker's largest resident set, the median over its version's workers.", '', `| grammar | kind | ${versions.join(' | ')} |`, `|---|---|${versions.map(() => '---|').join('')}`);
		for (const group of groups) {
			const at = (version: string) => summary.peaks.find((p) => `${p.grammar} | ${p.kind}` === group && p.version === version);
			lines.push(`| ${group} | ${versions.map((version) => amount(at(version)?.bytes ?? null, 'bytes')).join(' | ')} |`);
		}
		lines.push('');
	}
	if (summary.contaminated.length) {
		lines.push('## Contaminated', '');
		for (const c of summary.contaminated) lines.push(`- ${c.kind} ${c.grammar} against ${c.versus}: ${c.reasons.join('; ')}`);
		lines.push('');
	}
	if (summary.profiles.length) {
		lines.push('## CPU profiles', '', 'One more run of each worker, apart from the timed pairs, with the CPU profiler on over its timed window alone.', '', '| grammar | kind | version | profile |', '|---|---|---|---|');
		for (const p of summary.profiles) lines.push(`| ${p.grammar} | ${p.kind} | ${p.version} | ${p.at} |`);
		lines.push('');
	}
	if (summary.trajectories.length) {
		const mib = (bytes: number): string => (bytes / MiB).toFixed(1);
		lines.push(
			'## Trajectories',
			'',
			'One more run of each worker, apart from the timed pairs, reading after each of its batches the memory in MiB, the native trees still live and the garbage collections by kind (count per batch, and milliseconds per batch).',
			'',
			'| grammar | kind | version | batches | resident set, first → last (peak) | heap used, first → last | external, first → last | live trees, first → last | collections per batch |',
			'|---|---|---|---|---|---|---|---|---|'
		);
		for (const t of summary.trajectories) {
			const collections = Object.entries(t.gcPerBatch)
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([kind, { n, ms }]) => `${kind} ${n.toFixed(2)} (${ms.toFixed(3)} ms)`);
			lines.push(
				`| ${t.grammar} | ${t.kind} | ${t.version} | ${t.batches} | ${mib(t.first.rssBytes)} → ${mib(t.last.rssBytes)} (${mib(t.peakRssBytes)}) | ${mib(t.first.heapUsedBytes)} → ${mib(t.last.heapUsedBytes)} | ${mib(t.first.externalBytes)} → ${mib(t.last.externalBytes)} | ${t.first.liveTrees ?? '–'} → ${t.last.liveTrees ?? '–'} | ${collections.join(', ') || 'none'} |`
			);
		}
		lines.push('');
	}
	if (summary.calls.length)
		lines.push(
			'## Native calls',
			'',
			"One more run of each version per edit mode, apart from the timed pairs, with every native export wrapped and timed: joint reads each member just before its setter, split reads every member and then sets them, noedit makes no edit. A wrapped call is slower than a bare one.",
			'',
			...callsTable(summary.calls, [...new Set(summary.calls.map((run) => run.version))])
		);
	if (summary.diagnostics.length) {
		lines.push('## Diagnostic runs', '', 'One more run of each worker, apart from the timed pairs.', '', '| grammar | kind | version | instructions | context switches | counted over | unsupported |', '|---|---|---|---|---|---|---|');
		for (const d of summary.diagnostics)
			lines.push(`| ${d.grammar} | ${d.kind} | ${d.version} | ${d.instructions ?? '–'} | ${d.contextSwitches ?? '–'} | ${d.over === 'process' ? 'the whole process' : 'the timed window'} | ${d.unsupported.join('; ') || '–'} |`);
		lines.push('');
	}
	if (summary.trees.length) {
		const digest = ({ sha256, files }: { readonly sha256: string; readonly files: number }) => `${sha256.slice(0, 12)} (${files})`;
		const installs = summary.trees.some((tree) => tree.installBytes !== undefined);
		lines.push(
			'## Tree fingerprints (sha256, first 12)',
			'',
			`| tree | commit | runtime source | compiled runtime | native and wasm | working-tree diff |${installs ? ' host install |' : ''}`,
			`|---|---|---|---|---|---|${installs ? '---|' : ''}`
		);
		for (const { version, fingerprint: f, installBytes } of summary.trees) {
			const install = installs ? ` ${Object.entries(installBytes ?? {}).map(([grammar, bytes]) => `${grammar} ${(bytes / MiB).toFixed(1)} MiB`).join(', ') || '–'} |` : '';
			lines.push(
				`| ${version} | \`${f.commit.slice(0, 9)}\` | ${digest(f.sections.runtimeSource)} | ${digest(f.sections.compiledRuntime)} | ${digest(f.sections.nativeAndWasm)} | ${f.workingTreeDiffSha256 === EMPTY_DIFF ? 'clean' : f.workingTreeDiffSha256.slice(0, 12)} |${install}`
			);
		}
		lines.push('');
	}
	return lines.join('\n');
}
