import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { recordOf } from '@sittir/common/utils';
import rust from '../../rust/src/index.ts';

type ReadArena = {
	readOf(at: number): number;
	sourceOf(at: number): number;
	parsed(at: number): boolean;
	readSide(key: number, side: 'leading' | 'trailing' | 'inner'): readonly unknown[] | undefined;
};

const arenaOf = (root: unknown): ReadArena => (root as { $tree: { arena: ReadArena } }).$tree.arena;

const SOURCE = 'fn f() {\n    let a = b; // x\n}\n';
const MALFORMED = 'fn f() {} @@ fn g() {}';

const recordsOf = (root: any): number[] => [root, ...root.$query().$descendants].map((node) => recordOf(node)).filter((at): at is number => at !== undefined);
const letOf = (root: any) => root.$query().$descendants.ofType(rust.kinds.LetDeclaration).at(0);

describe("a read's identity is its own side record, apart from its source entry", () => {
	it("names its root's read for every record a read leaves, and another read of the same text by another", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const one = rs.parse(SOURCE);
		const other = rs.parse(SOURCE);
		const arena = arenaOf(one);
		const read = arena.readOf(recordOf(one)!);
		const records = recordsOf(one);
		expect(records.length).toBeGreaterThan(3);
		for (const at of records) expect(arena.readOf(at)).toBe(read);
		expect(read).not.toBe(arena.sourceOf(recordOf(one)!));
		expect(arena.readOf(recordOf(other)!)).not.toBe(read);
	});

	it("keeps each read's errors, sides and replaced ranges its own when the other read of the same text is released", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const one = rs.parse(MALFORMED);
		const other = rs.parse(MALFORMED);
		const regions = [{ start: 10, end: 12 }];
		expect(one.$errors.map((region: { span: unknown }) => region.span)).toEqual(regions);
		expect(other.$errors.map((region: { span: unknown }) => region.span)).toEqual(regions);
		one.statements()[0].$trivia.leading(rs.build.lineComment(' one'));
		other.statements()[1].$trivia.leading(rs.build.lineComment(' other'));
		expect(one.$render().toString()).toBe('// one\nfn f() {} @@ fn g() {}');
		expect(other.$render().toString()).toBe('fn f() {} @@ // other\nfn g() {}');
		one[Symbol.dispose]();
		expect(other.$errors.map((region: { span: unknown }) => region.span)).toEqual(regions);
		expect(other.$render().toString()).toBe('fn f() {} @@ // other\nfn g() {}');
	});

	it("reads back a comment its parse left on a side as that read's node, and one of another read of the same text as a record of the side's own", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const one = rs.parse(SOURCE);
		const other = rs.parse(SOURCE);
		const arena = arenaOf(one);
		const [own] = letOf(one).$trivia.trailing();
		const [foreign] = letOf(other).$trivia.trailing();
		letOf(one).$trivia.trailing(own, foreign);
		const [left, placed] = arena.readSide(recordOf(letOf(one))!, 'trailing') as [object, { readonly $record: number }];
		expect(left).toMatchObject({ $node: recordOf(own) });
		expect(placed).not.toHaveProperty('$node');
		expect([placed.$record === recordOf(foreign), arena.parsed(placed.$record)]).toEqual([false, false]);
	});
});
