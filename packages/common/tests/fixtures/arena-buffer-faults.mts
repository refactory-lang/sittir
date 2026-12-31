// Run with `node --import tsx <this file> <scenario>`: prints one JSON line
// reporting what an engine in arena storage does around one step of making
// or retiring the buffers over its chunks. `SITTIR_ARENA_FAULT=<step>:<n>`
// makes the `n`th run of that step fail; `at`, printed by a run without it,
// holds the counts of the steps run before the one each scenario aims at.
// A child process, because the variable is read once a thread, and because
// a wrong free ends the process.
import { createRequire } from 'node:module';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import rust from '../../../rust/src/index.ts';
import { standingWordsOf } from '../../src/built-arena.ts';
import { arenaRefOf } from '../../src/built-ref.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const addon = createRequire(import.meta.url)('../../../rust/native/index.cjs') as Record<string, any>;
let handle: object | undefined;
const createEngine = addon.createEngine;
addon.createEngine = (...args: unknown[]): object => (handle = createEngine(...args) as object);
let refusing = false;
const arenaRelease = addon.arenaRelease;
addon.arenaRelease = (engine: object, batch: Float64Array, told: number): unknown => arenaRelease(engine, refusing ? Float64Array.of(...batch, 1, 0) : batch, told);

interface Counts {
	readonly made: number;
	readonly pinned: number;
	readonly viewed: number;
	readonly detached: number;
	readonly freed: number;
}

function counts(): Counts {
	const [made, pinned, viewed, detached, freed] = addon.arenaBufferCounts() as number[];
	return { made: made!, pinned: pinned!, viewed: viewed!, detached: detached!, freed: freed! };
}

function collect(): void {
	const { Bun } = globalThis as { Bun?: { gc(sync: boolean): void } };
	if (Bun !== undefined) return Bun.gc(true);
	setFlagsFromString('--expose_gc');
	(runInNewContext('gc') as () => void)();
}

async function finalized(): Promise<void> {
	for (let turn = 0; turn < 6; turn++) {
		collect();
		await new Promise((resolve) => setImmediate(resolve));
	}
}

function tried(run: () => unknown): unknown {
	try {
		return run();
	} catch (error) {
		return `throws: ${(error as Error).message}`;
	}
}

const SOURCE = '// c\nfn a(x: u32) -> u32 { x + 1 }\n\nfn b() {}\n';
const LONG = Array.from({ length: 1000 }, (_, i) => `fn name_${i}(a: u32) -> u32 { a + ${i} }\n`).join('');
const WORDS = 64;
const CHUNK_WORDS = 1 << 14;
const SPARES = 280;
const MARK = 0xabcd;

let told = 0;

/** A chunk of words asked of the addon as the engine asks: with the count of freed chunks its answers told of so far. */
function words(length: number): { chunk: number; data: Uint32Array; meta: Uint8Array; freed: number[] } {
	const answer = addon.arenaWords(handle, length, false, told) as { chunk: number; data: Uint32Array; meta: Uint8Array; freed: number[] };
	told += answer.freed.length;
	return answer;
}

function open(length: number): unknown {
	const { chunk, data } = words(length);
	const zeros = data.length === length && data.every((word) => word === 0);
	data.fill(7);
	return { chunk, zeros };
}

async function parsed(): Promise<{ engine: any; root: any }> {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	const root = engine.parse(SOURCE) as any;
	for (const statement of root.statements()) String(statement);
	return { engine, root };
}

const scenarios: Record<string, () => Promise<object>> = {
	// The first chunk a builder opens, twice, then a print.
	async open() {
		const { root } = await parsed();
		const at = counts();
		const first = tried(() => open(WORDS));
		const after = counts();
		const second = tried(() => open(WORDS));
		const printed = tried(() => String(root));
		addon.dispose(handle);
		await finalized();
		return { at, first, after, second, printed, end: counts() };
	},
	// A read of a parsed file's chunks, twice.
	async read() {
		const engine = await rust.createEngine({ nodeStorage: 'arena' });
		const at = counts();
		const read = (): string => (engine.parse(SOURCE) as any).statements().map(String).join('|');
		const first = tried(read);
		const after = counts();
		const second = tried(read);
		tried(() => addon.dispose(handle));
		await finalized();
		return { at, first, after, second, end: counts() };
	},
	// Disposal, twice, with a print between.
	async dispose() {
		const { root } = await parsed();
		open(WORDS);
		const at = counts();
		const first = tried(() => addon.dispose(handle));
		const printed = tried(() => String(root));
		const second = tried(() => addon.dispose(handle));
		await finalized();
		return { at, first, printed, second, end: counts() };
	},
	// Freed chunks of 280 lengths, 18 MiB together: more than may wait for a
	// chunk of their length, so those freed first are given up.
	async spare() {
		await parsed();
		const at = counts();
		const views: Uint32Array[] = [];
		const refused: string[] = [];
		for (let n = 0; n < SPARES; n++) {
			try {
				views.push(words(CHUNK_WORDS - n).data);
			} catch (error) {
				refused.push(`${n}: ${(error as Error).message}`);
			}
		}
		const emptied = views.filter(({ length }) => length === 0).length;
		const firstEmptied = views.findIndex(({ length }) => length === 0);
		const detached = counts().detached - at.detached;
		addon.dispose(handle);
		await finalized();
		return { at, opened: views.length, refused, emptied, firstEmptied, detached, end: counts() };
	},
	// A list built and held, whose last chunk the next build's first new
	// chunk seals while its records live; that build is then made again, both
	// are printed and released, and what JavaScript counts is set beside what
	// native code counts.
	async seal() {
		const engine = await rust.createEngine({ nodeStorage: 'arena' });
		const root = engine.parse(LONG) as any;
		const census = (): unknown => {
			const { entries, counts } = arenaRefOf(root)!.arena.census();
			return { entries, counts };
		};
		const native = (): unknown => (engine as any).diagnostics?.arenaMemory?.().live;
		const built = (): any => root.$with.statements(...root.statements());
		const held = built();
		const at = counts();
		const before = [census(), native()];
		const first = tried(built);
		const refused = typeof first === 'string' ? first : undefined;
		const next: any = refused === undefined ? first : tried(built);
		const both = tried(() => [String(held) === LONG, String(next) === LONG]);
		const with2 = tried(() => [census(), native()]);
		const freed = tried(() => engine.release(next));
		const after = tried(() => [census(), native()]);
		const freedHeld = tried(() => engine.release(held));
		const empty = tried(() => [census(), native()]);
		engine.dispose();
		await finalized();
		return { at, refused, both, before, with2, after, empty, freed, freedHeld, end: counts() };
	},
	// An open chunk that holds nothing, then a longer one asked for twice,
	// which replaces it: what the arena holds around the first asking, and
	// the chunks the second says were freed.
	async reopen() {
		await parsed();
		const memory = (): number => (addon.arenaMemory(handle, new Float64Array(0)) as { chunks: number }).chunks;
		const held = words(WORDS);
		held.data.fill(7);
		const at = counts();
		const before = memory();
		const first = tried(() => open(2 * WORDS));
		const after = memory();
		const kept = held.data.length === WORDS && held.data.every((word) => word === 7);
		const second = tried(() => words(2 * WORDS).freed);
		addon.dispose(handle);
		await finalized();
		return { at, chunk: held.chunk, before, first, after, kept, second, end: counts() };
	},
	// A read whose release frees its chunks and is then refused, so that
	// JavaScript is not told of them; its words are overwritten from
	// JavaScript, and a second read of a text as long follows.
	async refuse() {
		const engine = await rust.createEngine({ nodeStorage: 'arena' });
		const names = (root: any): string => `${root.statements().length} ${root.statements().at(-1).name().$text()}`;
		const first = engine.parse(LONG) as any;
		const read = names(first);
		const { arena, at: record } = arenaRefOf(first)!;
		const words = standingWordsOf(arena, record!) as unknown as Uint32Array;
		const at = counts();
		refusing = true;
		const released = tried(() => {
			first[Symbol.dispose]();
			return String(first);
		});
		refusing = false;
		const length = words.length;
		words.fill(MARK);
		const second = tried(() => names(engine.parse(LONG.replaceAll('name_', 'nome_'))));
		const kept = words.length === length && words.every((word) => word === MARK);
		engine.dispose();
		await finalized();
		return { at, read, released, length, second, kept, end: counts() };
	},
	// A chunk a release freed, whose memory the turns after it give up with
	// no further call into the engine.
	async turn() {
		const engine = await rust.createEngine({ nodeStorage: 'arena' });
		const root = engine.parse(LONG) as any;
		const copied = (): any => root.$with.statements(...root.statements());
		const list = copied();
		engine.release(list);
		engine.release(copied());
		const at = counts();
		const turns: number[] = [];
		for (let turn = 0; turn < 4; turn++) {
			await new Promise((resolve) => setImmediate(resolve));
			turns.push(counts().detached - at.detached);
		}
		engine.dispose();
		await finalized();
		return { at, turns, end: counts() };
	},
	// A chunk's buffer given to another owner from JavaScript, which the
	// arena then finds gone.
	async transfer() {
		const { root } = await parsed();
		const { data } = words(WORDS);
		data.fill(7);
		const kept = new Uint32Array((data.buffer as ArrayBuffer).transfer());
		const first = tried(() => open(WORDS));
		const second = tried(() => open(WORDS));
		const printed = tried(() => String(root));
		const disposed = tried(() => addon.dispose(handle));
		await finalized();
		return { emptied: data.length === 0, first, second, printed, disposed, kept: kept.length === WORDS && kept.every((word) => word === 7) };
	},
	// The buffer under a chunk's counts given to another owner from
	// JavaScript, which the arena then finds gone.
	async transferCounts() {
		const { root } = await parsed();
		const { meta } = words(WORDS);
		const kept = new Uint8Array((meta.buffer as ArrayBuffer).transfer());
		const first = tried(() => open(WORDS));
		const second = tried(() => open(WORDS));
		const printed = tried(() => String(root));
		const disposed = tried(() => addon.dispose(handle));
		await finalized();
		return { emptied: meta.length === 0, first, second, printed, disposed, kept: kept.length > 0 };
	},
	// An engine nothing names any more, never disposed.
	async collect() {
		await (async () => {
			const { engine, root } = await parsed();
			open(WORDS);
			String(engine.render(root));
		})();
		handle = undefined;
		const at = counts();
		await finalized();
		return { at, end: counts() };
	},
	// The process ends with an engine in use.
	async exit() {
		const { root } = await parsed();
		open(WORDS);
		console.log(JSON.stringify({ printed: String(root), at: counts() }));
		process.exit(0);
	}
};

const scenario = scenarios[process.argv[2] ?? ''];
if (scenario === undefined) throw new Error(`no scenario ${process.argv[2]}`);
console.log(JSON.stringify(await scenario()));
