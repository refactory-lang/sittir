import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { harnessScript, type NodeStorage } from './paired-gate.ts';

export type WorkerKind = 'corpus' | 'built';

export const WINDOW_MS = 2000;
export const WARMUP_MS = 2000;

export interface WorkerRequest {
	readonly tree: string;
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly storage: NodeStorage;
	readonly warmupMs: number;
	readonly count: number | null;
	readonly out: string;
}

export interface WorkerResult {
	readonly count: number;
	readonly rows: Readonly<Record<string, readonly number[]>>;
	readonly cpu: { readonly userMicros: number; readonly systemMicros: number };
	readonly wallMs: number;
	readonly signature: string;
	readonly byEntry?: readonly { readonly name: string; readonly rendered: string; readonly edits: Readonly<Record<string, string>> }[];
	readonly cpuModel: string;
	readonly node: string;
	readonly v8: string;
	readonly buildProfile: string | undefined;
}

interface Disposable {
	[Symbol.dispose]?(): void;
}

interface Engine {
	parse(source: string, options?: object): Disposable;
	dispose(): void;
	readonly diagnostics: { readonly buildProfile?: string };
}

interface Batch {
	readonly times: Readonly<Record<string, number>>;
	readonly identity: unknown;
	readonly release: () => void;
}

interface BatchModule {
	corpusBatch(
		engine: Engine,
		sources: readonly string[],
		nonAscii: readonly string[]
	): {
		times: Record<string, number>;
		queried: number;
		roots: Disposable[];
		renders: string[];
		editedRenders: string[];
		editLabels: { entry: number; key: string }[];
		wholes: Disposable[];
		texts: string[];
	};
	builtBatch(engine: Engine, sources: readonly string[], nonAscii: readonly string[], built: unknown): { times: Record<string, number>; texts: string[]; counts: unknown };
	hash(value: unknown): string;
	nonAsciiSources(grammar: string, sources: readonly string[]): string[];
}

const scriptModule = async <T>(path: string): Promise<T> => (await import(pathToFileURL(harnessScript(path)).href)) as T;

const windowMs = (): number => Number(process.env['SITTIR_PAIRED_WINDOW_MS'] ?? WINDOW_MS);

export async function measure(request: WorkerRequest): Promise<WorkerResult> {
	const batches = await scriptModule<BatchModule>('scripts/ci/paired-refs/corpus-batch.mjs');
	const { cpuModel } = await scriptModule<{ cpuModel(): string }>('scripts/ci/arena-benchmark-cpu.mjs');
	const entries = JSON.parse(readFileSync(harnessScript(`scripts/ci/paired-refs/corpus-${request.grammar}.json`), 'utf8')) as {
		name: string;
		source: string;
	}[];
	const sources = entries.map((entry) => entry.source);
	const nonAscii = batches.nonAsciiSources(request.grammar, sources);
	const language = (await import(pathToFileURL(`${request.tree}/packages/${request.grammar}/dist/index.js`).href)).default as {
		createEngine(options: { nodeStorage: NodeStorage }): Promise<Engine>;
	};
	const engine = await language.createEngine({ nodeStorage: request.storage });
	try {
		let byEntry: WorkerResult['byEntry'];
		let batch: () => Batch;
		if (request.kind === 'corpus') {
			batch = () => {
				const run = batches.corpusBatch(engine, sources, nonAscii);
				if (byEntry === undefined) {
					const first = entries.map((entry, at) => ({ name: entry.name, rendered: batches.hash(run.renders[at]), edits: {} as Record<string, string> }));
					run.editLabels.forEach(({ entry, key }, at) => (first[entry]!.edits[key] = batches.hash(run.editedRenders[at])));
					byEntry = first;
				}
				return {
					times: run.times,
					identity: {
						rendered: batches.hash(run.renders),
						edits: batches.hash(run.editedRenders),
						texts: batches.hash(run.texts),
						entries: run.roots.length,
						editCount: run.editedRenders.length,
						leaves: run.texts.length,
						queried: run.queried
					},
					release: () => {
						for (const node of [...run.roots, ...run.wholes]) node[Symbol.dispose]?.();
					}
				};
			};
		} else {
			const { checkedBuiltText } = await scriptModule<{
				checkedBuiltText(root: string, grammar: string, engine: Engine, storage: NodeStorage, sources: readonly string[], nonAscii: readonly string[]): Promise<{ built: unknown }>;
			}>('scripts/ci/paired-refs/built-text.mjs');
			const { built } = await checkedBuiltText(request.tree, request.grammar, engine, request.storage, sources, nonAscii);
			batch = () => {
				const run = batches.builtBatch(engine, sources, nonAscii, built);
				return { times: run.times, identity: { texts: batches.hash(run.texts), leaves: run.texts.length, built: run.counts }, release: () => {} };
			};
		}
		let signature: string | undefined;
		const timed = (rows: Record<string, number[]> | undefined): void => {
			const run = batch();
			const identity = batches.hash(run.identity);
			if (signature === undefined) signature = identity;
			else if (identity !== signature) throw new Error(`${request.kind} ${request.grammar}: a batch gave other output than the first`);
			if (rows) for (const [key, ms] of Object.entries(run.times)) (rows[`${request.kind}.${key}`] ??= []).push(ms);
			run.release();
		};
		const warmupStart = performance.now();
		do {
			timed(undefined);
			await nextTurn();
		} while (performance.now() - warmupStart < request.warmupMs);
		const rows: Record<string, number[]> = {};
		const usage = process.resourceUsage();
		const start = performance.now();
		let count = 0;
		while (request.count === null ? count === 0 || performance.now() - start < windowMs() : count < request.count) {
			timed(rows);
			count++;
			await nextTurn();
		}
		const wallMs = performance.now() - start;
		const after = process.resourceUsage();
		return {
			count,
			rows,
			cpu: { userMicros: after.userCPUTime - usage.userCPUTime, systemMicros: after.systemCPUTime - usage.systemCPUTime },
			wallMs,
			signature: signature!,
			...(byEntry === undefined ? {} : { byEntry }),
			cpuModel: cpuModel(),
			node: process.version,
			v8: process.versions.v8,
			buildProfile: engine.diagnostics.buildProfile
		};
	} finally {
		engine.dispose();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const request = JSON.parse(process.argv[2]!) as WorkerRequest;
	writeFileSync(request.out, JSON.stringify(await measure(request)) + '\n');
}
