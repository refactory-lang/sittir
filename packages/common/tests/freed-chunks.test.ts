import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getActiveBackend } from '../../rust/src/backend.ts';
import rust from '../../rust/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Opened {
	readonly chunk: number;
	readonly allocation: number;
	readonly data: Uint32Array;
	readonly meta: Uint8Array;
	readonly freed: readonly number[];
}

function addon(): any {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(status.reason);
	return status.native;
}

function collect(): void {
	const { Bun } = globalThis as { Bun?: { gc(sync: boolean): void } };
	if (Bun !== undefined) return Bun.gc(true);
	setFlagsFromString('--expose_gc');
	(runInNewContext('gc') as () => void)();
}

/** Lets the finalizer of every buffer nothing holds any more run. */
async function finalized(): Promise<void> {
	for (let turn = 0; turn < 3; turn++) {
		collect();
		await new Promise((resolve) => setImmediate(resolve));
	}
}

const ITEMS = 1000;
const MARK = 0xfeedface;
const source = Array.from({ length: ITEMS }, (_, i) => `fn name_${i}(a: u32) -> u32 { a + ${i} }\n`).join('');

describe('the memory of a chunk an arena freed', () => {
	const arenaWords = vi.spyOn(addon(), 'arenaWords');
	const arenaRelease = vi.spyOn(addon(), 'arenaRelease');
	const readWords = vi.spyOn(addon(), 'readWords');
	let engine: any;
	let root: any;
	beforeEach(async () => {
		engine = await rust.createEngine({ nodeStorage: 'arena' });
		root = engine.parse(source);
		arenaWords.mockClear();
		arenaRelease.mockClear();
		readWords.mockClear();
	});
	afterEach(() => engine.dispose());
	afterAll(() => {
		arenaWords.mockRestore();
		arenaRelease.mockRestore();
		readWords.mockRestore();
	});

	const copied = (): any => root.$with.statements(...root.statements());
	const opened = (): Opened[] => arenaWords.mock.results.map(({ value }) => value as Opened);
	const freed = (): readonly number[] => [...opened().flatMap((chunk) => chunk.freed), ...arenaRelease.mock.results.flatMap(({ value }) => (value as number[] | null) ?? [])];
	const release = (list: any): void => {
		engine.release(list);
		engine.release(copied());
	};
	const open = (length: number): Opened => (addon().arenaWords as (...args: unknown[]) => Opened)(arenaWords.mock.calls[0]![0], length, true);

	it('is used again, in a program that never pauses', () => {
		const grown = (rounds: number): number => {
			for (; rounds > 0; rounds--) engine.release(copied());
			return process.memoryUsage().rss / 2 ** 20;
		};
		const before = grown(20);
		expect(grown(400) - before).toBeLessThan(100);
	});

	it('keeps its buffer for the next chunk of its length, which is another chunk and reads as zeros', () => {
		const list = copied();
		const { data, chunk, allocation } = opened()[0]!;
		const { length } = data;
		expect(data.some((word) => word !== 0)).toBe(true);
		release(list);
		expect(freed()).toContain(chunk);
		expect(data.length).toBe(length);
		const next = open(length);
		expect([next.chunk === chunk, next.allocation === allocation, next.data.buffer === data.buffer]).toEqual([false, false, true]);
		expect(next.data.every((word) => word === 0)).toBe(true);
	});

	it('is given up at the next turn when no chunk took it: its views read as empty, and its finalizer frees it', async () => {
		const counts = (): number[] => addon().arenaBufferCounts() as number[];
		const list = copied();
		const { data, chunk } = opened()[0]!;
		const { length } = data;
		release(list);
		expect([freed().includes(chunk), data.length]).toEqual([true, length]);
		const [, , , detached, finalizersRun] = counts();
		await new Promise((resolve) => setImmediate(resolve));
		expect(data.length).toBe(0);
		expect(counts()[3]!).toBeGreaterThan(detached!);
		await finalized();
		expect(counts()[4]!).toBeGreaterThan(finalizersRun!);
		expect(String(copied())).toBe(source);
	});

	it('is read by no other view over it either, though the arrays the arena gave are gone', async () => {
		engine.release(copied());
		const views = (({ data, meta }) => [new Uint32Array(data.buffer), new Uint8Array(meta.buffer)])(open(1024));
		arenaWords.mockClear();
		await finalized();
		expect(views.map(({ length }) => length > 0)).toEqual([true, true]);
		engine.dispose();
		expect(views.map(({ length }) => length)).toEqual([0, 0]);
	});

	it('is refused once its buffer was given to another owner, which keeps the memory', async () => {
		const list = copied();
		const { data } = opened().find(({ data }) => data.length === ITEMS + 1)!;
		const { length, buffer } = data;
		const words = data.slice();
		const kept = new Uint32Array((buffer as ArrayBuffer).transfer());
		expect(data.length).toBe(0);
		expect(() => String(list)).toThrow();
		const gone = "the buffer over an arena chunk is detached or not over the chunk's memory";
		expect(() => String(list)).toThrow(gone);
		expect(() => open(length)).toThrow(gone);
		expect(() => engine.parse(source)).toThrow(gone);
		expect(kept).toEqual(words);
		engine.dispose();
		await finalized();
		expect(kept).toEqual(words);
	});

	it('is read by no view once its engine is disposed, the first made or the last, a chunk having one buffer', () => {
		const file = engine.parse(source);
		expect(file.statements()).toHaveLength(ITEMS);
		const read = readWords.mock.results.findIndex(({ value }) => value?.data !== undefined);
		const first = readWords.mock.results[read]!.value as { data: Uint32Array; meta: Uint8Array };
		const last = addon().readWords(...readWords.mock.calls[read]!) as typeof first;
		expect([last.data.buffer === first.data.buffer, last.meta.buffer === first.meta.buffer]).toEqual([true, true]);
		engine.release(file);
		engine.release(copied());
		engine.dispose();
		expect([first.data, first.meta, last.data, last.meta].map(({ length }) => length)).toEqual([0, 0, 0, 0]);
	});

	it('is left alone by the finalizers that run once it was handed out again', async () => {
		const list = copied();
		const lengths = opened().map(({ data }) => data.length);
		release(list);
		const next = lengths.map((length) => open(length).data.fill(MARK));
		await finalized();
		for (const data of next) expect(data.every((word) => word === MARK)).toBe(true);
		expect(String(copied())).toBe(source);
	});

	it('is left alone by the finalizers that run once its engine was disposed', async () => {
		for (let round = 0; round < 5; round++) release(copied());
		const left = copied();
		engine.dispose();
		expect(() => left.statements()).toThrow();
		using other: any = await rust.createEngine({ nodeStorage: 'arena' });
		const file = other.parse(source);
		const again = file.$with.statements(...file.statements());
		await finalized();
		expect(String(again)).toBe(source);
	});

	it.each([
		['an edit made', () => copied()],
		['a parse left', () => engine.parse(source)]
	])('answers none of the nodes %s in it', (_, made) => {
		const file = made();
		const [item] = file.statements();
		const name = item.name();
		engine.release(file);
		for (let round = 0; round < 5; round++) copied();
		for (const read of [() => file.statements(), () => item.name(), () => name.$text(), () => String(item)]) expect(read).toThrow(/released/);
	});

	it('answers no query over a file that was released', () => {
		const file = engine.parse(source);
		const [item] = file.statements();
		const query = engine.query(item);
		engine.release(file);
		for (let round = 0; round < 5; round++) copied();
		expect(() => engine.query(item)).toThrow(/released/);
		expect(() => [...query.$descendants]).toThrow(/released/);
	});
});
