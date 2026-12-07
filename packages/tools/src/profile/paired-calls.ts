import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { performance, PerformanceObserver } from 'node:perf_hooks';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import type { NodeStorage } from './paired-gate.ts';
import { batchModule, corpusEntries, scriptModule, type Engine } from './paired-workloads.ts';

export type CallsMode = 'joint' | 'split' | 'noedit';

export const CALLS_MODES: readonly CallsMode[] = ['joint', 'split', 'noedit'];

export const CALLS_WARMUP_MS = 1000;

export const CALLS_WINDOW_MS = 3000;

const CALLS_MIN_BATCHES = 50;

export interface CallsRequest {
	readonly tree: string;
	readonly grammar: string;
	readonly storage: NodeStorage;
	readonly mode: CallsMode;
	readonly warmupMs: number;
	readonly windowMs: number;
	readonly out: string;
}

export interface CallsResult {
	readonly trees: number;
	readonly batches: number;
	readonly usPerTree: Readonly<Record<string, number>>;
	readonly calls: Readonly<Record<string, { readonly perTree: number; readonly usPerTree: number }>>;
	readonly gc: Readonly<Record<string, { readonly perBatch: number; readonly usPerTree: number }>>;
	readonly cpuModel: string;
	readonly sink: number;
}

export interface CallsRun {
	readonly version: string;
	readonly grammar: string;
	readonly mode: CallsMode;
	readonly result: CallsResult;
}

const GC_KINDS: Readonly<Record<number, string>> = { 1: 'minor', 2: 'major', 4: 'incremental', 8: 'weakcb' };

const PHASES: Readonly<Record<CallsMode, readonly string[]>> = {
	joint: ['parse', 'render', 'edit', 'release'],
	split: ['parse', 'render', 'read', 'set', 'release'],
	noedit: ['parse', 'render']
};

interface Tally {
	n: number;
	ms: number;
}

const tally = (into: Map<string, Tally>, key: string, ms: number): void => {
	const entry = into.get(key) ?? { n: 0, ms: 0 };
	entry.n++;
	entry.ms += ms;
	into.set(key, entry);
};

export async function measureCalls(request: CallsRequest): Promise<CallsResult> {
	const calls = new Map<string, Tally>();
	const gcs = new Map<string, Tally>();
	let recording = false;
	let phase = 'parse';
	const wrap = (owner: Record<string, unknown>, name: string, label: string): void => {
		const call = owner[name];
		if (typeof call !== 'function') return;
		owner[name] = function (this: unknown, ...args: unknown[]): unknown {
			if (!recording) return Reflect.apply(call, this, args);
			const start = performance.now();
			try {
				return Reflect.apply(call, this, args);
			} finally {
				tally(calls, `${phase} ${label}`, performance.now() - start);
			}
		};
	};
	const native = createRequire(import.meta.url)(`${request.tree}/packages/${request.grammar}/native/index.cjs`) as Record<string, unknown> & {
		readonly SittirEngine: { readonly prototype: Record<string, unknown> };
	};
	for (const name of Object.keys(native)) if (name !== 'SittirEngine') wrap(native, name, name);
	const prototype = native.SittirEngine.prototype;
	for (const name of Object.getOwnPropertyNames(prototype)) if (name !== 'constructor' && typeof Object.getOwnPropertyDescriptor(prototype, name)?.value === 'function') wrap(prototype, name, `engine.${name}`);
	const language = (await import(pathToFileURL(`${request.tree}/packages/${request.grammar}/dist/index.js`).href)).default as {
		createEngine(options: { nodeStorage: NodeStorage }): Promise<Engine>;
	};
	const engine = await language.createEngine({ nodeStorage: request.storage });
	const batches = await batchModule();
	const { cpuModel } = await scriptModule<{ cpuModel(): string }>('scripts/ci/arena-benchmark-cpu.mjs');
	const sources = corpusEntries(request.grammar).map((entry) => entry.source);
	const observer = new PerformanceObserver((list) => {
		if (!recording) return;
		for (const entry of list.getEntries()) {
			const detail: unknown = 'detail' in entry ? entry.detail : undefined;
			const kind = typeof detail === 'object' && detail !== null && 'kind' in detail && typeof detail.kind === 'number' ? detail.kind : undefined;
			tally(gcs, (kind === undefined ? undefined : GC_KINDS[kind]) ?? String(kind), entry.duration);
		}
	});
	observer.observe({ entryTypes: ['gc'] });
	const time: Record<string, number> = Object.fromEntries(PHASES[request.mode].map((name) => [name, 0]));
	const timed = <T>(name: string, step: () => T): T => {
		phase = name;
		const start = performance.now();
		try {
			return step();
		} finally {
			time[name]! += performance.now() - start;
		}
	};
	let sink = 0;
	const batch = (): void => {
		const roots = timed('parse', () => sources.map((source) => engine.parse(source)));
		timed('render', () => {
			for (const node of roots) {
				const rendered = engine.render(node);
				sink += rendered.toString().length;
				rendered[Symbol.dispose]?.();
			}
		});
		const results =
			request.mode === 'joint'
				? timed('edit', () => batches.editPhase(roots))
				: request.mode === 'split'
					? (() => {
							const reads = timed('read', () => roots.flatMap((node) => batches.editableMembers(node).map(([, setter, read]) => ({ node, setter, value: read.call(node) }))));
							return timed('set', () => reads.map(({ node, setter, value }) => batches.setMember(node, setter, value)));
						})()
					: [];
		sink += results.length;
		if (request.mode !== 'noedit')
			timed('release', () => {
				for (const node of results) node[Symbol.dispose]?.();
			});
		for (const node of roots) node[Symbol.dispose]?.();
	};
	try {
		const warm = performance.now();
		let warmed = 0;
		do {
			batch();
			warmed++;
			await nextTurn();
		} while (performance.now() - warm < request.warmupMs);
		const count = Math.max(CALLS_MIN_BATCHES, Math.ceil((request.windowMs * warmed) / (performance.now() - warm)));
		globalThis.gc?.();
		for (const name of Object.keys(time)) time[name] = 0;
		recording = true;
		for (let at = 0; at < count; at++) {
			batch();
			await nextTurn();
		}
		await nextTurn();
		recording = false;
		const trees = count * sources.length;
		const per = (ms: number): number => (ms * 1000) / trees;
		return {
			trees,
			batches: count,
			usPerTree: Object.fromEntries(Object.entries(time).map(([name, ms]) => [name, per(ms)])),
			calls: Object.fromEntries([...calls].sort((a, b) => b[1].ms - a[1].ms).map(([key, { n, ms }]) => [key, { perTree: n / trees, usPerTree: per(ms) }])),
			gc: Object.fromEntries([...gcs].map(([kind, { n, ms }]) => [kind, { perBatch: n / count, usPerTree: per(ms) }])),
			cpuModel: cpuModel(),
			sink
		};
	} finally {
		observer.disconnect();
		engine.dispose();
	}
}

const MODE_OF_PHASE: readonly (readonly [string, CallsMode])[] = [
	['parse', 'joint'],
	['render', 'joint'],
	['edit', 'joint'],
	['release', 'joint'],
	['read', 'split'],
	['set', 'split']
];

export function callsTable(runs: readonly CallsRun[], versions: readonly string[]): string[] {
	const first = versions[0]!;
	const lines: string[] = [];
	for (const grammar of new Set(runs.map((run) => run.grammar))) {
		const of = (version: string, mode: CallsMode) => runs.find((run) => run.grammar === grammar && run.version === version && run.mode === mode)?.result;
		const cell = (value: number | null): string => (value === null ? '–' : value.toFixed(2));
		const difference = (value: number | null, against: number | null): string => (value === null || against === null ? '–' : `${value - against >= 0 ? '+' : ''}${(value - against).toFixed(2)}`);
		const row = (label: string, mode: CallsMode, value: (result: CallsResult) => number): void => {
			const values = versions.map((version) => {
				const result = of(version, mode);
				return result === undefined ? null : value(result);
			});
			lines.push(`| ${label} | ${values.map(cell).join(' | ')} | ${values.slice(1).map((v) => difference(v, values[0]!)).join(' | ')} |`);
		};
		const most = (mode: CallsMode, value: (result: CallsResult) => number | undefined): number =>
			Math.max(
				0,
				...versions.map((version) => {
					const result = of(version, mode);
					return result === undefined ? 0 : (value(result) ?? 0);
				})
			);
		const trees = of(first, 'joint')?.trees ?? 0;
		lines.push(
			`### ${grammar} (${trees} trees per process)`,
			'',
			`| µs per tree | ${versions.join(' | ')} | ${versions.slice(1).map((version) => `${version} − ${first}`).join(' | ')} |`,
			`|---|${versions.map(() => '---|').join('')}${versions.slice(1).map(() => '---|').join('')}`
		);
		for (const [name, mode] of MODE_OF_PHASE) row(`**${name}**`, mode, (result) => result.usPerTree[name] ?? 0);
		for (const name of ['parse', 'render']) row(`**${name} without edits**`, 'noedit', (result) => result.usPerTree[name] ?? 0);
		row('gc, all kinds, without edits', 'noedit', (result) => Object.values(result.gc).reduce((sum, gc) => sum + gc.usPerTree, 0));
		for (const [name, mode] of MODE_OF_PHASE) {
			const named = [...new Set(versions.flatMap((version) => Object.keys(of(version, mode)?.calls ?? {})))].filter((call) => call.startsWith(`${name} `)).sort();
			for (const call of named) row(`call ${call} (calls/tree ${most(mode, (result) => result.calls[call]?.perTree).toFixed(2)})`, mode, (result) => result.calls[call]?.usPerTree ?? 0);
		}
		const kinds = [...new Set(versions.flatMap((version) => Object.keys(of(version, 'joint')?.gc ?? {})))].sort();
		for (const kind of kinds) row(`gc ${kind} (per batch ${most('joint', (result) => result.gc[kind]?.perBatch).toFixed(2)})`, 'joint', (result) => result.gc[kind]?.usPerTree ?? 0);
		lines.push('');
	}
	return lines;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const request = JSON.parse(process.argv[2]!) as CallsRequest;
	writeFileSync(request.out, JSON.stringify(await measureCalls(request)) + '\n');
}
