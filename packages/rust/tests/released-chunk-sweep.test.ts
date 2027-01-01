// A read whose tree is released leaves nothing of its chunks in JavaScript:
// once the release crosses, the arena forgets each chunk native freed (its
// count tables, its views over them and its sources' texts), for an ASCII and a
// non-ASCII source alike. Each source is long enough to take a sources chunk
// of its own, so releasing its tree frees that chunk too.
import { createRequire } from 'node:module';
import { queryObjects } from 'node:v8';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { chunkOf } from '@semmetree/common/engine';
import { recordOf } from '@semmetree/common/utils';
import { routeReadOf } from '../../common/src/record-view.ts';
import rust from '../src/index.ts';

type SourceText = { readonly live: boolean; readonly text: unknown; readonly table: unknown };
type ReadArena = {
	sourceOf(read: readonly [number, number]): number;
	sourceText(source: number, node: number): SourceText;
	readonly format: Parameters<typeof chunkOf>[1];
};

const ROUNDS = 10;
const SOURCES = {
	ASCII: (round: number) => Array.from({ length: 2000 }, (_, n) => `fn f${round}_${n}() { let s = "text"; }\n`).join(''),
	'non-ASCII': (round: number) => Array.from({ length: 2000 }, (_, n) => `fn é${round}_${n}() { let s = "日本🎉"; }\n`).join('')
};

interface BunHeap {
	gcAndSweep(): void;
	heapStats(): { readonly objectTypeCounts: Readonly<Record<string, number>> };
}

/** How many Uint16Arrays and Uint32Arrays are alive, by the running engine's own count. */
function liveViews(): readonly number[] {
	if (process.versions.bun === undefined) return [Uint16Array, Uint32Array].map((type) => queryObjects(type, { format: 'count' }));
	const heap = createRequire(import.meta.url)('bun:jsc') as BunHeap;
	heap.gcAndSweep();
	const { objectTypeCounts } = heap.heapStats();
	return [Uint16Array, Uint32Array].map((type) => objectTypeCounts[type.name] ?? 0);
}

describe.each(Object.entries(SOURCES))('a released read of a %s source', (_, sourceOf) => {
	it('leaves no count table, view or source text of its freed chunks', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const round = (n: number): SourceText => {
			const root = rs.parse(sourceOf(n));
			const arena = (root as { $tree: { arena: ReadArena } }).$tree.arena;
			const at = recordOf(root)!;
			const source = arena.sourceOf(routeReadOf(root)!);
			const record = arena.sourceText(source, at);
			expect(root.statements()[0].name().$text()).toBe(sourceOf(n).slice(3, sourceOf(n).indexOf('(')));
			root[Symbol.dispose]();
			return record;
		};
		round(0);
		await nextTurn();
		const before = liveViews();
		const released = [];
		for (let n = 1; n <= ROUNDS; n++) {
			released.push(round(n));
			await nextTurn();
		}
		await nextTurn();
		expect(released.filter((record) => record.live || record.text !== null || record.table !== null)).toEqual([]);
		expect(liveViews().map((count, n) => count - before[n]! < ROUNDS)).toEqual([true, true]);
	});
});

const sourcesChunk = (root: unknown): number => {
	const arena = (root as { $tree: { arena: ReadArena } }).$tree.arena;
	return chunkOf(arena.sourceOf(routeReadOf(root as object)!), arena.format);
};

async function everyNumberHandedOut(rs: any): Promise<number> {
	let highest = 0;
	for (let n = 0; ; n++) {
		const small = rs.parse('fn q() {}\n');
		const chunk = sourcesChunk(small);
		small[Symbol.dispose]();
		if (chunk < highest) break;
		highest = chunk;
		if (n % 4096 === 0) await nextTurn();
	}
	await nextTurn();
	return highest;
}

describe('a read whose sources chunk number comes back after every number was handed out', () => {
	it("reads its leaves' text as often as asked, though an earlier read freed that number", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const big = (name: string): string => `fn ${name}() {}\n` + Array.from({ length: 4000 }, (_, n) => `fn f${n}() { let s = "text"; }\n`).join('');
		const first = rs.parse(big('a'));
		expect(first.statements()[0].name().$text()).toBe('a');
		first[Symbol.dispose]();
		await nextTurn();
		await everyNumberHandedOut(rs);
		const second = rs.parse(big('z'));
		const leaf = second.statements()[0].name();
		expect([leaf.$text(), leaf.$text(), leaf.$text()]).toEqual(['z', 'z', 'z']);
	});

	it('builds over a node it built in a chunk whose number an earlier read had', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const first = rs.parse(Array.from({ length: 4000 }, (_, n) => `fn f${n}() { let s = "text"; }\n`).join(''));
		expect(first.statements().map((item: any) => item.name().$text())).toHaveLength(4000);
		first[Symbol.dispose]();
		await nextTurn();
		const highest = await everyNumberHandedOut(rs);
		const root = rs.parse('fn a() {}\nfn b() {}\n');
		const list = [...root.statements()];
		list[0] = list[0].$with.name(rs.build.identifier('c'));
		expect(chunkOf(recordOf(list[0])!, root.$tree.arena.format)).toBeLessThan(highest);
		expect(String(root.$with.statements(...list))).toBe('fn c() {}\nfn b() {}\n');
	});

	it('leaves the record that stands there now alone when the earlier one is disposed of again', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const source = Array.from({ length: 4000 }, (_, n) => `fn f${n}() {}\n`).join('');
		const earlier = new Map<number, any>();
		for (let n = 0; n < 30; n++) {
			const root = rs.parse(source);
			earlier.set(recordOf(root)!, root);
			root[Symbol.dispose]();
			await nextTurn();
		}
		for (const root of earlier.values()) expect(() => root.statements()).toThrow('the chunk its record was in is freed');
		await everyNumberHandedOut(rs);
		let second = rs.parse(source);
		for (let tries = 0; !earlier.has(recordOf(second)!) && tries < 100; tries++) {
			second[Symbol.dispose]();
			rs.parse('fn q() {}\n')[Symbol.dispose]();
			second = rs.parse(source);
		}
		const first = earlier.get(recordOf(second)!);
		expect(first).toBeDefined();
		first[Symbol.dispose]();
		expect(() => first.statements()).toThrow('the chunk its record was in is freed');
		expect(second.statements()[3999].name().$text()).toBe('f3999');
	});
});
