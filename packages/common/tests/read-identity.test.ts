import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { routeReadOf } from '../src/record-view.ts';
import rust from '../../rust/src/index.ts';

type ReadArena = { sourceOf(read: readonly [number, number]): number };

const arenaOf = (root: unknown): ReadArena => (root as { $tree: { arena: ReadArena } }).$tree.arena;

const SOURCE = 'fn f() {\n    let a = b; // x\n}\n';
const MALFORMED = 'fn f() {} @@\n\nfn g() {}\n';

describe("a read's identity is its own side record, apart from its source entry", () => {
	it("names its root's read for every node a read leaves, and another read of the same text by another", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const one = rs.parse(SOURCE);
		const other = rs.parse(SOURCE);
		const read = routeReadOf(one)!;
		const nodes = Array.from(one.$query().$descendants as Iterable<any>).filter((node) => typeof node === 'object');
		expect(nodes.length).toBeGreaterThan(3);
		for (const node of nodes) expect(routeReadOf(node)).toEqual(read);
		expect(read[0]).not.toBe(arenaOf(one).sourceOf(read));
		expect(routeReadOf(other)).not.toEqual(read);
	});

	it('names no read for a node of a tree a builder or an edit made, also where nobody changed it', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse(`${SOURCE}fn g() {}\n`);
		const copy = root.statements()[1].$with.name(rs.build.identifier('h'));
		const placed = rs.build.sourceFile({ statements: [root.statements()[0]] });
		expect([copy, copy.parameters(), placed, placed.statements()[0]].map(routeReadOf)).toEqual([undefined, undefined, undefined, undefined]);
		expect(routeReadOf(root)).toBeDefined();
		root.statements()[1].$update((draft: any) => void (draft.name = rs.build.identifier('k')));
		expect([root, ...root.statements(), root.statements()[0].body()].map(routeReadOf)).toEqual([undefined, undefined, undefined, undefined]);
	});

	it("keeps each read's errors, sides and replaced ranges its own when the other read of the same text is released", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const one = rs.parse(MALFORMED);
		const other = rs.parse(MALFORMED);
		const regions = [{ start: 10, end: 12 }];
		expect(one.$errors.map((region: { span: unknown }) => region.span)).toEqual(regions);
		expect(other.$errors.map((region: { span: unknown }) => region.span)).toEqual(regions);
		one.statements()[0].$update((draft: any) => {
			draft.$trivia.with({ leading: [rs.build.lineComment(' one')] });
		});
		other.statements()[1].$update((draft: any) => {
			draft.$trivia.with({ leading: [rs.build.lineComment(' other')] });
		});
		expect(one.$render().toString()).toBe('// one\nfn f() {} @@\n\nfn g() {}\n');
		expect(other.$render().toString()).toBe('fn f() {} @@\n\n// other\nfn g() {}\n');
		one[Symbol.dispose]();
		expect(other.$errors.map((region: { span: unknown }) => region.span)).toEqual(regions);
		expect(other.$render().toString()).toBe('fn f() {} @@\n\n// other\nfn g() {}\n');
	});
});
