import { writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { performance } from 'node:perf_hooks';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { addonOf, engineOf, observeGcs, scriptModule, tally, workload, type Engine, type EntryHashes, type Sample, type Tally, type Workload, type WorkloadRequest } from './paired-workloads.ts';

export const WINDOW_MS = 2000;
export const WARMUP_MS = 2000;
export const TRAJECTORY_BATCHES = 150;
export const CPU_PROFILE_INTERVAL_MICROS = 50;

export interface WorkerRequest extends WorkloadRequest {
	readonly warmupMs: number;
	readonly count: number | null;
	readonly out: string;
	readonly trajectory?: boolean;
	readonly cpuProfile?: string;
}

export interface BatchReading {
	readonly rssBytes: number;
	readonly heapUsedBytes: number;
	readonly externalBytes: number;
	readonly arrayBuffersBytes: number;
	readonly liveTrees: number | null;
	readonly gc: Readonly<Record<string, Tally>>;
}

export interface WorkerResult {
	readonly count: number;
	readonly rows: Readonly<Record<string, readonly number[]>>;
	readonly cpu: { readonly userMicros: number; readonly systemMicros: number };
	readonly contextSwitches: { readonly voluntary: number; readonly involuntary: number };
	readonly wallMs: number;
	readonly peakRssBytes: number;
	readonly signature: string;
	readonly byEntry?: readonly EntryHashes[];
	readonly facts: Readonly<Record<string, string>>;
	readonly inputs?: Readonly<Record<string, string>>;
	readonly cpuModel: string;
	readonly node: string;
	readonly v8: string;
	readonly buildProfile: string | undefined;
	readonly trajectory?: readonly BatchReading[];
}

const windowMs = (): number => Number(process.env['SMTREE_PAIRED_WINDOW_MS'] ?? WINDOW_MS);

function collector(request: WorkerRequest, hash: (value: unknown) => string) {
	const rows: Record<string, number[]> = {};
	const identities = new Map<string, string>();
	const entries: EntryHashes[] = [];
	const facts: Record<string, string> = {};
	const inputs: Record<string, string> = {};
	const take = (part: string, sample: Sample, record: boolean): void => {
		const identity = hash(sample.identity);
		const first = identities.get(part);
		if (first === undefined) {
			identities.set(part, identity);
			entries.push(...(sample.entries?.() ?? []));
			Object.assign(facts, sample.facts);
			Object.assign(inputs, sample.inputs);
		} else if (identity !== first) throw new Error(`${request.kind} ${request.grammar}: a batch gave other output than the first`);
		if (record) for (const [key, value] of Object.entries(sample.values)) (rows[`${request.kind}.${key}`] ??= []).push(value);
		sample.release?.();
	};
	return { rows, entries, facts, inputs, take, signature: () => hash([identities.get('window'), identities.get('after') ?? null]) };
}

function trajectoryOf(request: WorkerRequest) {
	const addon = addonOf<{ liveTreeCount?(): number }>(request);
	const readings: BatchReading[] = [];
	let gcs = new Map<string, Tally>();
	const observer = observeGcs((kind, ms) => tally(gcs, kind, ms));
	return {
		readings,
		read: (): void => {
			const memory = process.memoryUsage();
			readings.push({
				rssBytes: memory.rss,
				heapUsedBytes: memory.heapUsed,
				externalBytes: memory.external,
				arrayBuffersBytes: memory.arrayBuffers,
				liveTrees: addon.liveTreeCount?.() ?? null,
				gc: Object.fromEntries(gcs)
			});
			gcs = new Map();
		},
		stop: (): void => observer.disconnect()
	};
}

async function windowProfiler(into: string) {
	const session = new Session();
	session.connect();
	await session.post('Profiler.enable');
	await session.post('Profiler.setSamplingInterval', { interval: CPU_PROFILE_INTERVAL_MICROS });
	await session.post('Profiler.start');
	return async (): Promise<void> => {
		const { profile } = await session.post('Profiler.stop');
		session.disconnect();
		writeFileSync(into, JSON.stringify(profile));
	};
}

async function warmUp(request: WorkerRequest, load: Workload, take: (sample: Sample) => void): Promise<void> {
	const batch = load.warmup ?? (load.calibrated ? async (at: number) => take(await load.sample(at)) : undefined);
	if (batch === undefined) return;
	const start = performance.now();
	let done = 0;
	do {
		await batch(done++);
		await nextTurn();
	} while (performance.now() - start < request.warmupMs || done < ((load.calibrated ? load.warmupBatches : undefined) ?? 1));
}

export async function measure(request: WorkerRequest): Promise<WorkerResult> {
	const { hash } = await scriptModule<{ hash(value: unknown): string }>('scripts/ci/paired-refs/corpus-batch.mjs');
	const { cpuModel } = await scriptModule<{ cpuModel(): string }>('scripts/ci/arena-benchmark-cpu.mjs');
	const engines = new Map<'portable' | undefined, Engine>();
	const opened = async (api?: 'portable'): Promise<Engine> => {
		const engine = engines.get(api) ?? (await engineOf(request, api));
		engines.set(api, engine);
		return engine;
	};
	try {
		const load = await workload(request, opened);
		const collected = collector(request, hash);
		await warmUp(request, load, (sample) => collected.take('window', sample, false));
		const trajectory = request.trajectory ? trajectoryOf(request) : undefined;
		const profiled = request.cpuProfile === undefined ? undefined : await windowProfiler(request.cpuProfile);
		const usage = process.resourceUsage();
		const start = performance.now();
		let count = 0;
		if (load.calibrated) {
			while (request.count === null ? count === 0 || performance.now() - start < windowMs() : count < request.count) {
				collected.take('window', await load.sample(count), true);
				count++;
				await nextTurn();
				trajectory?.read();
			}
		} else {
			collected.take('window', await load.measure(), true);
			count = 1;
		}
		const wallMs = performance.now() - start;
		const after = process.resourceUsage();
		await profiled?.();
		trajectory?.stop();
		if (load.calibrated && load.after) for (const sample of await load.after(count)) collected.take(sample.part ?? 'after', sample, true);
		return {
			count,
			rows: collected.rows,
			cpu: { userMicros: after.userCPUTime - usage.userCPUTime, systemMicros: after.systemCPUTime - usage.systemCPUTime },
			contextSwitches: {
				voluntary: after.voluntaryContextSwitches - usage.voluntaryContextSwitches,
				involuntary: after.involuntaryContextSwitches - usage.involuntaryContextSwitches
			},
			wallMs,
			peakRssBytes: process.resourceUsage().maxRSS * 1024,
			signature: collected.signature(),
			...(collected.entries.length ? { byEntry: collected.entries } : {}),
			facts: collected.facts,
			...(Object.keys(collected.inputs).length ? { inputs: collected.inputs } : {}),
			cpuModel: cpuModel(),
			node: process.version,
			v8: process.versions.v8,
			buildProfile: engines.get(undefined)?.diagnostics.buildProfile,
			...(trajectory && { trajectory: trajectory.readings })
		};
	} finally {
		for (const engine of engines.values()) engine.dispose();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const request = JSON.parse(process.argv[2]!) as WorkerRequest;
	writeFileSync(request.out, JSON.stringify(await measure(request)) + '\n');
}
