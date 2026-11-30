// A read whose tree is released leaves nothing of its chunks in JavaScript:
// once the release crosses, the arena forgets each chunk native freed (its
// count tables, its views over them and its sources' texts), for an ASCII and a
// non-ASCII source alike. Each source is long enough to take a sources chunk
// of its own, so releasing its tree frees that chunk too.
import { queryObjects } from 'node:v8';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { recordOf } from '@sittir/common/utils';
import rust from '../src/index.ts';

type SourceText = { readonly live: boolean; readonly text: unknown; readonly table: unknown };
type ReadArena = {
	sourceOf(at: number): number;
	sourceText(source: number, node: number): SourceText;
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
