import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { recordOf } from '@sittir/common/utils';
import rust from '../src/index.ts';

type ReadArena = { readSide(key: number, side: 'leading' | 'trailing' | 'inner'): unknown[] };

const arenaOf = (root: unknown): ReadArena => (root as { $tree: { arena: ReadArena } }).$tree.arena;
const first = (root: any, kind: number): any => root.$query().$descendants.ofType(kind).at(0);

describe("a read node's sides, read from its records", () => {
	it('names a comment its parse placed by its node, its span and its kind', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('// only\n');
		expect(arenaOf(root).readSide(recordOf(root)!, 'inner')).toEqual([{ $node: expect.any(Number), $span: { start: 0, end: 7 }, $type: rust.kinds.LineComment }]);
	});

	it('names an ERROR its parse placed as it names a comment, between the gap kinds its record keeps', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() { § }\n');
		const inner = arenaOf(root).readSide(recordOf(first(root, rust.kinds.Block))!, 'inner');
		expect(inner).toHaveLength(3);
		expect(inner[1]).toEqual({ $node: expect.any(Number), $span: { start: 9, end: 11 }, $type: 65535 });
		expect(inner[0]).toBe(inner[2]);
		expect(typeof inner[0]).toBe('number');
	});

	it('reads a written side as written, and leaves the other side as its parse placed it', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() {\n    g(a, b); // tail\n}\n');
		const statement = () => root.statements()[0].body().statements()[0];
		const arena = arenaOf(root);
		expect(arena.readSide(recordOf(statement())!, 'trailing')).toEqual([{ $node: expect.any(Number), $span: { start: 22, end: 29 }, $type: rust.kinds.LineComment }]);
		expect(arena.readSide(recordOf(statement())!, 'leading')).toEqual([]);
		using comment = rs.build.lineComment(' w');
		statement().$update((draft: any) => {
			draft.$trivia.with({ leading: [comment] });
		});
		for (const side of ['leading', 'trailing'] as const) expect(arena.readSide(recordOf(statement())!, side)).toEqual([{ $type: rust.kinds.LineComment, $record: expect.any(Number) }]);
		expect(String(root.$render())).toBe('fn f() {\n    // w\n    g(a, b); // tail\n}\n');
	});
});
