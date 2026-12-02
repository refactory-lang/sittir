// A read whose tree is released leaves nothing of its chunks in JavaScript:
// once the release crosses, the arena forgets each chunk native freed (its
// count tables, its views over them and its sources' texts), for an ASCII and a
// non-ASCII source alike. Each source is long enough to take a sources chunk
// of its own, so releasing its tree frees that chunk too.
import { queryObjects } from 'node:v8';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { chunkOf } from '@sittir/common/engine';
import { recordOf } from '@sittir/common/utils';
import rust from '../src/index.ts';

type SourceText = { readonly live: boolean; readonly text: unknown; readonly table: unknown };
type ReadArena = {
	sourceOf(at: number): number;
	sourceText(source: number, node: number): SourceText;
	readonly format: Parameters<typeof chunkOf>[1];
};

const ROUNDS = 10;
const SOURCES = {
	ASCII: (round: number) => Array.from({ length: 2000 }, (_, n) => `fn f${round}_${n}() { let s = "text"; }\n`).join(''),
	'non-ASCII': (round: number) => Array.from({ length: 2000 }, (_, n) => `fn é${round}_${n}() { let s = "日本🎉"; }\n`).join('')
};

describe.each(Object.entries(SOURCES))('a released read of a %s source', (_, sourceOf) => {
	it('leaves no count table, view or source text of its freed chunks', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const round = (n: number): SourceText => {
			const root = rs.parse(sourceOf(n));
			const arena = (root as { $tree: { arena: ReadArena } }).$tree.arena;
			const at = recordOf(root)!;
			const source = arena.sourceOf(at);
			const record = arena.sourceText(source, at);
			expect(root.statements()[0].name().$text()).toBe(sourceOf(n).slice(3, sourceOf(n).indexOf('(')));
			root[Symbol.dispose]();
			return record;
		};
		round(0);
		await nextTurn();
		const views = (): readonly number[] => [queryObjects(Uint16Array, { format: 'count' }), queryObjects(Uint32Array, { format: 'count' })];
		const before = views();
		const released = [];
		for (let n = 1; n <= ROUNDS; n++) {
			released.push(round(n));
			await nextTurn();
		}
		await nextTurn();
		expect(released.filter((record) => record.live || record.text !== null || record.table !== null)).toEqual([]);
		expect(views().map((count, n) => count - before[n]! < ROUNDS)).toEqual([true, true]);
	});
});

describe('a read whose sources chunk number comes back after every number was handed out', () => {
	it("reads its leaves' text as often as asked, though an earlier read freed that number", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const big = (name: string): string => `fn ${name}() {}\n` + Array.from({ length: 4000 }, (_, n) => `fn f${n}() { let s = "text"; }\n`).join('');
		const sourcesChunk = (root: unknown): number => {
			const arena = (root as { $tree: { arena: ReadArena } }).$tree.arena;
			return chunkOf(arena.sourceOf(recordOf(root)!), arena.format);
		};
		const first = rs.parse(big('a'));
		expect(first.statements()[0].name().$text()).toBe('a');
		first[Symbol.dispose]();
		await nextTurn();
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
		const second = rs.parse(big('z'));
		const leaf = second.statements()[0].name();
		expect([leaf.$text(), leaf.$text(), leaf.$text()]).toEqual(['z', 'z', 'z']);
	});
});
