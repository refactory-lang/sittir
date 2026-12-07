import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stableGrammars } from '@sittir/codegen/grammars';
import { measureBuilt } from '../built.ts';
import { holdPeers as holdPeerWork } from './hold-peers.ts';
import { contamination, readConditions, type Conditions } from './paired-conditions.ts';
import { builtProfile, distinctTrees, fingerprint, gateVersions, parseVersion, sameFingerprint, type NativeProfile, type ReferenceTree, type Version } from './paired-gate.ts';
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
import { KINDS, grammarsOf, rowName, selectedKinds, type WorkerKind } from './paired-kinds.ts';
import { WARMUP_MS, type WorkerRequest, type WorkerResult } from './paired-worker.ts';
import { kindsOfRows } from './paired-workloads.ts';
import { median } from './storage-common.ts';

export interface PairedOptions {
	readonly versions: readonly string[];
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
	readonly seed?: number;
}

export interface PairedSeams {
	readonly spawnWorker?: (request: WorkerRequest, launch: Launch) => Promise<WorkerResult>;
	readonly host?: Host;
	readonly history?: string;
	readonly readConditions?: () => Promise<Conditions>;
	readonly gate?: (versions: readonly Version[], grammars: readonly string[], profile: NativeProfile) => Promise<void>;
	readonly fingerprint?: (tree: string, into: string) => void;
	readonly sameFingerprint?: (before: string, after: string) => void;
	readonly harness?: () => void;
	readonly reference?: () => ReferenceTree;
}

export interface Receipt {
	readonly version: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly pair: number;
	readonly aa: boolean;
	readonly order: 0 | 1;
	readonly count: number;
	readonly start: string;
	readonly end: string;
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
}

export interface ControlSummary {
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
	readonly versions: readonly Version[];
	readonly rows: readonly RowSummary[];
	readonly control: readonly ControlSummary[];
	readonly contaminated: readonly { readonly kind: WorkerKind; readonly grammar: string; readonly versus: string; readonly reasons: readonly string[] }[];
	readonly identity: Omit<IdentityVerdict, 'mismatches'>;
	readonly mismatches: IdentityVerdict['mismatches'];
	readonly diagnostics: readonly Diagnostic[];
	readonly peaks: readonly { readonly kind: WorkerKind; readonly grammar: string; readonly version: string; readonly bytes: number }[];
	readonly moved: readonly string[];
}

const WORKER = fileURLToPath(new URL('./paired-worker.js', import.meta.url));

const MiB = 2 ** 20;

async function spawnWorker(request: WorkerRequest, launch: Launch): Promise<WorkerResult> {
	const ran = await runCapped(workerCommand(process.execPath, ['--expose-gc', WORKER, JSON.stringify(request)], launch), { cwd: request.tree, env: { ...process.env, NODE_ENV: 'production' } }, launch.rssCap);
	if (ran.killedAt !== null) throw new Error(`its resident set reached ${Math.round(ran.killedAt / MiB)} MiB, past the cap of ${Math.round(launch.rssCap / MiB)} MiB, half the machine's memory; killed`);
	if (ran.code !== 0) throw new Error(`it exited ${ran.code ?? ran.signal}: ${ran.stderr.trim()}`);
	return JSON.parse(readFileSync(request.out, 'utf8')) as WorkerResult;
}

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

const worded = (kind: WorkerKind, decision: Decision): RowDecision =>
	KINDS[kind].unit === 'ms' ? decision : decision === 'slower' ? 'larger' : decision === 'faster' ? 'smaller' : decision;

export async function run(options: PairedOptions, seams: PairedSeams = {}): Promise<number> {
	(seams.harness ?? (() => measureBuilt('paired-refs')))();
	const versions = options.versions.map((spec) => parseVersion(spec, seams.reference ?? resolveReference));
	if (!versions.length) throw new Error('paired-refs needs at least one version');
	const names = new Set(versions.map((version) => version.name));
	if (names.size !== versions.length) throw new Error('every version needs its own name');
	const base = versions[0]!;
	const identity = options.identity ?? base.name;
	if (!(options.aa === undefined ? names.has(identity) : identity === base.name)) throw new Error(`--identity ${identity} names no measured version`);
	const others = options.aa === undefined ? versions.slice(1) : [];
	if (options.aa === undefined && !others.length) throw new Error('an A/B run needs a second version; an A/A run takes --aa <pairs>');
	const grammars = options.grammars?.length ? [...options.grammars] : [...stableGrammars()];
	const named = options.rows?.length ? options.rows : undefined;
	if (named !== undefined && options.kinds?.length) throw new Error('take --rows or --kinds, not both');
	const gc = options.gc ?? named?.includes('matchedPipelineMs') ?? false;
	const kinds = named === undefined ? selectedKinds(options.kinds, gc) : await kindsOfRows(named);
	const planned = kinds.flatMap((kind) => grammarsOf(kind, grammars).map((grammar) => ({ kind, grammar })));
	const unmeasured = options.kinds?.length || named !== undefined ? kinds.find((kind) => !grammarsOf(kind, grammars).length) : undefined;
	if (unmeasured !== undefined) throw new Error(`${unmeasured} measures ${KINDS[unmeasured].grammar} alone, which --grammars leaves out`);
	if (!planned.length) throw new Error('nothing to measure');
	const host = seams.host ?? thisHost;
	const launch: Launch = { cpus: pinnedCpus(options.cpus, host), rssCap: host.memory / 2 };
	const profile = options.profile ?? (await builtProfile(base.tree, grammars[0]!));
	const seed = options.seed ?? 1;
	const out = options.output;
	mkdirSync(join(out, 'results'), { recursive: true });
	await (seams.gate ?? ((v, g, p) => gateVersions(v, g, p)))(versions, grammars, profile);
	const trees = distinctTrees(versions);
	for (const version of trees) (seams.fingerprint ?? fingerprint)(version.tree, join(out, `before-${version.name}.json`));

	const conditions = seams.readConditions ?? (() => readConditions());
	const spawn = seams.spawnWorker ?? spawnWorker;
	const receipts: Receipt[] = [];
	const runs: IdentityRun[] = [];
	const peaks = new Map<string, { kind: WorkerKind; grammar: string; version: string; bytes: number[] }>();
	let last: Conditions | undefined;
	let machine: Pick<WorkerResult, 'cpuModel' | 'node' | 'v8'> | undefined;
	const keep = (kind: WorkerKind, row: string): boolean => named === undefined || named.includes(rowName(kind, row));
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

	const launched = (label: string, request: WorkerRequest, using: Launch): Promise<WorkerResult> =>
		spawn(request, using).catch((error: unknown) => {
			throw new Error(`the ${request.kind} worker of ${label} on ${request.grammar}: ${error instanceof Error ? error.message : String(error)}`);
		});
	const work = async (version: Version, label: string, kind: WorkerKind, grammar: string, count: number | null, pair: number, aa: boolean, order: 0 | 1) => {
		const before = last ?? (await conditions());
		const result = join(out, 'results', `${kind}-${grammar}-${label}-${pair}-${order}.json`);
		const start = new Date().toISOString();
		const measured = await launched(label, requestOf(version, kind, grammar, count, result), launch);
		const end = new Date().toISOString();
		const after = await conditions();
		last = after;
		const reasons = [...new Set([...contamination(before), ...contamination(after)])];
		receipts.push({ version: label, kind, grammar, pair, aa, order, count: measured.count, start, end, before, after, contaminated: reasons, cpus: launch.cpus, peakRssBytes: measured.peakRssBytes, result });
		const peak = `${kind} ${grammar} ${version.name}`;
		peaks.set(peak, { kind, grammar, version: version.name, bytes: [...(peaks.get(peak)?.bytes ?? []), measured.peakRssBytes] });
		writeFileSync(join(out, 'receipts.json'), JSON.stringify(receipts, null, 2) + '\n');
		machine ??= measured;
		runs.push({ version: version.name, kind, grammar, byEntry: measured.byEntry, facts: measured.facts });
		return { measured, reasons };
	};

	const pairOf = async (other: Version, label: string, kind: WorkerKind, grammar: string, count: number, pair: number, aa: boolean) => {
		const order: 0 | 1 = (pair % 2) as 0 | 1;
		const first = order === 0 ? await work(base, aa ? `${base.name}-a` : base.name, kind, grammar, count, pair, aa, 0) : undefined;
		const second = await work(other, label, kind, grammar, count, pair, aa, order === 0 ? 1 : 0);
		const baseRun = first ?? (await work(base, aa ? `${base.name}-a` : base.name, kind, grammar, count, pair, aa, 1));
		return { values: valuesOf(baseRun.measured, second.measured, (row) => keep(kind, row)), reasons: [...new Set([...baseRun.reasons, ...second.reasons])] };
	};

	const rows: RowSummary[] = [];
	const control: ControlSummary[] = [];
	const contaminated: PairedSummary['contaminated'][number][] = [];
	const historyPath = seams.history ?? noiseHistoryPath(out);
	const earlier = readNoiseHistory(historyPath);
	const measuredNoise: NoiseEntry[] = [];
	const controlRatios = new Map<string, { kind: WorkerKind; grammar: string; row: string; ratios: number[]; contaminatedRatios: number[] }>();
	const addControl = (kind: WorkerKind, grammar: string, values: Map<string, RowValues>, dirty: boolean) => {
		for (const [row, pairValues] of values) {
			const ratio = ratioOf(pairValues);
			if (ratio === null) continue;
			const key = `${kind} ${grammar} ${row}`;
			const entry = controlRatios.get(key) ?? { kind, grammar, row, ratios: [], contaminatedRatios: [] };
			(dirty ? entry.contaminatedRatios : entry.ratios).push(ratio);
			if (!dirty) measuredNoise.push({ at: new Date().toISOString(), cpu: machine?.cpuModel ?? 'unknown', grammar, row, ratio });
			controlRatios.set(key, entry);
		}
	};
	const series = async (kind: WorkerKind, grammar: string, other: Version, count: number): Promise<RowSummary[]> => {
		const clean = new Map<string, { base: number[]; other: number[]; ratios: number[] }>();
		const seenRows = new Set<string>();
		const unrated = new Set<string>();
		const decided = new Map<string, Decision>();
		const history = [...earlier, ...measuredNoise];
		const floorOf = (row: string) => rowFloor(history, grammar, row);
		const deltaOf = (row: string) => effectiveDelta(floorOf(row));
		let pairs = 0;
		let target = PAIRS_START;
		let dirty = 0;
		let reasonsSeen: string[] = [];
		let pair = 0;
		while (pairs < target) {
			const { values, reasons } = await pairOf(other, other.name, kind, grammar, count, pair++, false);
			for (const row of values.keys()) seenRows.add(row);
			if (reasons.length) {
				reasonsSeen = [...new Set([...reasonsSeen, ...reasons])];
				if (++dirty > 1) break;
				continue;
			}
			pairs++;
			for (const [row, pairValues] of values) {
				const entry = clean.get(row) ?? { base: [], other: [], ratios: [] };
				entry.base.push(pairValues.base);
				entry.other.push(pairValues.other);
				const ratio = ratioOf(pairValues);
				if (ratio === null) unrated.add(row);
				else entry.ratios.push(ratio);
				clean.set(row, entry);
			}
			if (pairs < target) continue;
			const rated = [...clean].filter(([row]) => !unrated.has(row));
			for (const [row, { ratios }] of rated) if (!decided.has(row) && decidePairs(ratios, deltaOf(row)) !== 'inconclusive') decided.set(row, decidePairs(ratios, deltaOf(row)));
			target += rated.some(([row]) => !decided.has(row)) ? morePairs(pairs, 'inconclusive') : 0;
		}
		if (dirty > 1) contaminated.push({ kind, grammar, versus: other.name, reasons: reasonsSeen });
		return [...seenRows].map((row) => {
			const entry = clean.get(row) ?? { base: [], other: [], ratios: [] };
			const rated = !unrated.has(row) && entry.ratios.length > 0;
			const final: Decision = !rated || pairs < PAIRS_MAX ? 'inconclusive' : decideFinal(entry.ratios, deltaOf(row), seed);
			return {
				kind,
				grammar,
				row,
				versus: other.name,
				unit: KINDS[kind].unit,
				base: medianOrNull(entry.base),
				other: medianOrNull(entry.other),
				ratios: entry.ratios,
				median: medianOrNull(entry.ratios),
				range: entry.ratios.length ? bootstrapMedianRange(entry.ratios, seed) : null,
				floor: floorOf(row),
				delta: deltaOf(row),
				decision: worded(kind, dirty > 1 ? 'contaminated' : unrated.has(row) ? 'inconclusive' : (decided.get(row) ?? final))
			};
		});
	};
	const diagnostics: Diagnostic[] = [];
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
	const aaLabel = `${base.name}-b`;
	let hold: ReturnType<typeof holdPeerWork> extends Promise<infer H> ? H | undefined : never;
	try {
		if (options.holdPeers && process.platform === 'darwin') hold = await holdPeerWork({ exclusive: true });
		const counts = new Map<string, number>();
		const reported = new Set<string>();
		for (const { kind, grammar } of planned)
			if (KINDS[kind].calibrated) {
				const { measured } = await work(base, base.name, kind, grammar, null, -1, false, 0);
				counts.set(`${kind} ${grammar}`, measured.count);
				for (const row of Object.keys(measured.rows)) reported.add(rowName(kind, row));
			}
		const unknown = named?.filter((row) => !reported.has(row)) ?? [];
		if (unknown.length) throw new Error(`--rows names no corpus, built or construction row: ${unknown.join(', ')}`);
		const countOf = (kind: WorkerKind, grammar: string) => counts.get(`${kind} ${grammar}`) ?? 1;

		if (options.aa !== undefined) {
			for (const { kind, grammar } of planned)
				for (let pair = 0; pair < options.aa; pair++) {
					const { values, reasons } = await pairOf(base, aaLabel, kind, grammar, countOf(kind, grammar), pair, true);
					addControl(kind, grammar, values, reasons.length > 0);
				}
		} else {
			let controlPair = 0;
			const controlRun = async () => {
				for (const { kind, grammar } of planned.filter((entry, at) => planned.findIndex((other) => other.kind === entry.kind) === at)) {
					const { values, reasons } = await pairOf(base, aaLabel, kind, grammar, countOf(kind, grammar), controlPair, true);
					addControl(kind, grammar, values, reasons.length > 0);
				}
				controlPair++;
			};
			await controlRun();
			for (const { kind, grammar } of planned)
				for (const other of others) rows.push(...(await series(kind, grammar, other, countOf(kind, grammar))));
			await controlRun();
		}
		if (options.diagnose)
			for (const { kind, grammar } of planned)
				for (const version of [base, ...others]) {
					diagnostics.push(await diagnose(version, kind, grammar, countOf(kind, grammar)));
					writeFileSync(join(out, 'diagnostics.json'), JSON.stringify(diagnostics, null, 2) + '\n');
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
	if (!moved.includes(base.name)) appendNoiseHistory(historyPath, measuredNoise);
	const { mismatches, ...verdict } = judgeIdentity(versions, identity, runs);
	const summary: PairedSummary = {
		cpu: machine?.cpuModel ?? 'unknown',
		node: machine?.node ?? process.version,
		v8: machine?.v8 ?? process.versions.v8,
		profile,
		cpus: launch.cpus,
		versions,
		rows,
		control,
		contaminated,
		identity: verdict,
		mismatches,
		diagnostics,
		peaks: [...peaks.values()].map(({ bytes, ...at }) => ({ ...at, bytes: median(bytes) })),
		moved
	};
	writeFileSync(join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
	writeFileSync(join(out, 'summary.md'), summaryMarkdown(summary));
	for (const name of moved) process.stderr.write(`paired-refs: ${name}'s tree changed during the run\n`);
	return mismatches.length || moved.length ? 1 : 0;
}

const SHOWN_APART = 10;

const percent = (ratio: number | null | undefined): string => (ratio == null ? '–' : `×${ratio.toFixed(3)}`);

const amount = (value: number | null, unit: RowSummary['unit']): string =>
	value === null ? '–' : unit === 'ms' ? `${value.toFixed(3)} ms` : `${(value / 2 ** 20).toFixed(3)} MiB`;

export function summaryMarkdown(summary: PairedSummary): string {
	const pinned = summary.cpus === null ? '' : `, workers pinned to CPUs ${summary.cpus}`;
	const lines = [`# Paired run`, '', `${summary.cpu}, node ${summary.node}, V8 ${summary.v8}, ${summary.profile} builds${pinned}.`, ''];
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
		lines.push('## Rows', '', '| grammar | row | versus | base | other | pairs | median | range | noise floor | δ | decision |', '|---|---|---|---|---|---|---|---|---|---|---|');
		for (const r of summary.rows)
			lines.push(
				`| ${r.grammar} | ${r.row} | ${r.versus} | ${amount(r.base, r.unit)} | ${amount(r.other, r.unit)} | ${r.ratios.map(percent).join(' ') || '–'} | ${percent(r.median)} | ${r.range ? `${percent(r.range.low)}–${percent(r.range.high)}` : '–'} | ${r.floor === null ? '–' : `${(r.floor * 100).toFixed(1)}%`} | ${(r.delta * 100).toFixed(1)}% | ${r.decision} |`
			);
		lines.push('');
	}
	if (summary.control.length) {
		lines.push('## A/A control', '', '| grammar | row | clean pairs | contaminated pairs | noise floor |', '|---|---|---|---|---|');
		for (const c of summary.control)
			lines.push(
				`| ${c.grammar} | ${c.row} | ${c.ratios.map(percent).join(' ') || '–'} | ${c.contaminatedRatios.map(percent).join(' ') || '–'} | ${c.floor === null ? '–' : `${(c.floor * 100).toFixed(2)}%`} |`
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
	if (summary.diagnostics.length) {
		lines.push('## Diagnostic runs', '', 'One more run of each worker, apart from the timed pairs.', '', '| grammar | kind | version | instructions | context switches | counted over | unsupported |', '|---|---|---|---|---|---|---|');
		for (const d of summary.diagnostics)
			lines.push(`| ${d.grammar} | ${d.kind} | ${d.version} | ${d.instructions ?? '–'} | ${d.contextSwitches ?? '–'} | ${d.over === 'process' ? 'the whole process' : 'the timed window'} | ${d.unsupported.join('; ') || '–'} |`);
		lines.push('');
	}
	return lines.join('\n');
}
