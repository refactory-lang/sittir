import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { isErrorNode } from '@sittir/common/utils';
import { arenaRefOf, siteOf } from '../../common/src/built-ref.ts';
import { unitSidesOf } from '../../common/src/node-data.ts';
import { writeUnitSides } from '../../common/src/sides.ts';
import rust from '../src/index.ts';

const addon = createRequire(import.meta.url)('../native/index.cjs') as Record<string, unknown>;
let calls = 0;
for (const [name, value] of Object.entries(addon)) {
	if (typeof value !== 'function' || name === 'SittirEngine' || /^[A-Z]/.test(name)) continue;
	addon[name] = function (this: unknown, ...args: unknown[]) {
		calls++;
		return (value as (...args: unknown[]) => unknown).apply(this, args);
	};
}

/** `read`'s value and the native calls a second run of it makes. The first run views, once, each chunk a native write left a row in. */
function crossings<T>(read: () => T): { readonly value: T; readonly calls: number } {
	const first = read();
	const before = calls;
	const value = read();
	expect(value).toEqual(first);
	return { value, calls: calls - before };
}

const shape = (entries: readonly unknown[]): unknown[] => entries.map((entry) => (typeof entry === 'number' ? entry : String((entry as { $render(): unknown }).$render())));

describe("a built record's side is read from its record in the arena, with no native call", () => {
	it('reads a written leading side back: its gap codes, then its row', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const statement = rs.build.expressionStatement(rs.build.identifier('a')).$trivia.with({ leading: [rs.build.layout.blankline, '// c', rs.build.layout.newline] });
		const read = crossings(() => statement.$trivia.leading());
		expect(shape(read.value)).toEqual([rs.kinds.Blankline, '// c\n', rs.kinds.Newline]);
		expect(read.calls).toBe(0);
	});

	it('reads a side its codes hold whole, and a side no write gave it as empty', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const statement = rs.build.expressionStatement(rs.build.identifier('a')).$trivia.with({ trailing: [rs.build.layout.space] });
		const read = crossings(() => [statement.$trivia.trailing(), statement.$trivia.leading()]);
		expect(read.value.map(shape)).toEqual([[rs.kinds.Space], []]);
		expect(read.calls).toBe(0);
	});

	it('reads each gap kind back from the header code a write keeps it in', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const gaps = ['tight', 'space', 'tab', 'newline', 'blankline', 'doubleBlankline'] as const;
		const kinds = [rs.kinds.Tight, rs.kinds.Space, rs.kinds.Tab, rs.kinds.Newline, rs.kinds.Blankline, rs.kinds.DoubleBlankline];
		const statements = gaps.map((gap) => rs.build.expressionStatement(rs.build.identifier('a')).$trivia.with({ leading: [rs.build.layout[gap]], trailing: [rs.build.layout[gap]] }));
		const read = crossings(() => statements.map((statement) => [...statement.$trivia.leading(), ...statement.$trivia.trailing()]));
		expect(read.value).toEqual(kinds.map((kind) => [kind, kind]));
		expect(read.calls).toBe(0);
	});

	it('reads a comment and a layout member written to an inner side', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const block = rs.build.block().$trivia.with({ inner: ['/* c */', rs.build.layout.newline] });
		const read = crossings(() => block.$trivia.inner());
		expect(shape(read.value)).toEqual(['/* c */', rs.kinds.Newline]);
		expect(read.calls).toBe(0);
	});

	it('reads an ERROR a read placed, written to a side before any build opened a string chunk, as its source text', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const read = rs.parse('fn f() { § }\n');
		const error = read.$query().$descendants.ofType(rust.kinds.Block).at(0).$trivia.inner().find(isErrorNode);
		const block = rs.build.block().$trivia.with({ trailing: [error] });
		expect(block.$trivia.trailing().map((entry: { $text(): string }) => entry.$text())).toEqual(['§']);
		expect(String(block.$render())).toBe('{} §');
	});
});

describe("a built record's sides are written into its record in the arena, with no native call but the release of what an update replaced and one copy of the comments a changed copy keeps", () => {
	it("writes a record's own side, a leaf's site and a copy's sites", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const comment = rs.build.lineComment(' c');
		const assignment = rs.build.assignmentExpression({ left: rs.build.identifier('a'), right: rs.build.identifier('b') });
		assignment.left().$update((draft: any) => {
			draft.$trivia.with({ leading: ['/* l */'] });
		});
		const statement = rs.build.expressionStatement(assignment);
		const made = (write: () => unknown): unknown => {
			const before = calls;
			const written = write();
			return [calls - before, written];
		};
		expect(made(() => statement.$update((draft: any) => draft.$trivia.with({ leading: [rs.build.layout.newline, comment] })))).toEqual([1, undefined]);
		const held = statement.content().expression();
		const before = calls;
		const copy = held.$with.right(rs.build.identifier('c'));
		expect(calls - before).toBe(1);
		expect(shape(statement.$trivia.leading())).toEqual([rs.kinds.Newline, '// c\n']);
		expect(String(copy.$render())).toBe('/* l */ a = c');
	});

	it("copies its source's leaf sites but not one at the word it replaces, holds each copied row once more, and writes a row the two share anew for the one written", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const assignment = rs.build.assignmentExpression({ left: rs.build.identifier('a'), right: rs.build.identifier('b') });
		assignment.left().$update((draft: any) => {
			draft.$trivia.with({ leading: ['/* l */'] });
		});
		assignment.right().$update((draft: any) => {
			draft.$trivia.with({ leading: ['/* r */'] });
		});
		const [left, right] = [assignment.left(), assignment.right()];
		const copy = assignment.$with.right(rs.build.identifier('c'));
		const { arena } = arenaRefOf(copy)!;
		const [, word, item] = siteOf(left.$site);
		const [, rightWord] = siteOf(right.$site);
		const [from, to] = [arenaRefOf(assignment)!.at!, arenaRefOf(copy)!.at!];
		const link = copy.left().$link;
		expect(shape(arena.leafSide(to, word!, item!, 'leading', link)!)).toEqual(['/* l */']);
		expect(arena.leafSide(to, rightWord!, 0, 'leading', link)).toBeUndefined();
		arena.writeLeafSide(to, word!, item!, 'leading', [{ $type: rs.kinds.BlockComment, $record: arenaRefOf(rs.build.blockComment(rs.build.blockCommentRegular(' n ')))!.at! }], copy);
		expect(shape(arena.leafSide(from, word!, item!, 'leading', left.$link)!)).toEqual(['/* l */']);
		expect(shape(arena.leafSide(to, word!, item!, 'leading', link)!)).toEqual(['/* n */']);
		assignment[Symbol.dispose]();
		expect(String(copy.$render())).toBe('/* n */ a = c');
	});

	it("replaces every unit side of its record and no other record's, keeps its own sides, and refuses a unit's inner side before writing any", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn a() {}\n/* c */ ;\nfn b() {}\n');
		const [one, other] = [root.$with.statements(...root.statements()), root.$with.statements(...root.statements())];
		one.$update((draft: any) => {
			draft.$trivia.with({ leading: ['// own'] });
		});
		const units = (node: object) => unitSidesOf(node)!.map((unit) => ({ ...unit, leading: unit.leading === undefined ? undefined : shape(unit.leading), trailing: unit.trailing === undefined ? undefined : shape(unit.trailing) }));
		expect(() => writeUnitSides(one, [{ slot: '_statements', item: 1, leading: [rs.build.lineComment(' a')], inner: [rs.build.lineComment(' in')] }])).toThrow(/inner side on a node with no record/);
		expect(units(one)).toEqual([{ slot: '_statements', item: 1, leading: ['/* c */'] }]);
		writeUnitSides(one, [{ slot: '_statements', item: 1, trailing: [rs.build.lineComment(' t')] }]);
		expect(units(one)).toEqual([{ slot: '_statements', item: 1, trailing: ['// t\n'] }]);
		expect(units(other)).toEqual([{ slot: '_statements', item: 1, leading: ['/* c */'] }]);
		expect(shape(one.$trivia.leading())).toEqual(['// own\n']);
		writeUnitSides(one, []);
		expect(units(one)).toEqual([]);
	});
});

describe("a built record's unit and leaf sites are read from its record in the arena, with no native call", () => {
	it("reads a rebuilt record's unit sides, by slot and item", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn a() {}\n/* c */ ;\nfn b() {}\n');
		const copy = root.$with.statements(...root.statements());
		const read = crossings(() => unitSidesOf(copy)!);
		expect(read.value.map((unit) => ({ ...unit, leading: unit.leading === undefined ? undefined : shape(unit.leading) }))).toEqual([{ slot: '_statements', item: 1, leading: ['/* c */'] }]);
		expect(read.calls).toBe(0);
	});

	it("reads a built leaf's written side from the site its holder keeps", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const assignment = rs.build.assignmentExpression({ left: rs.build.identifier('a'), right: rs.build.identifier('b') });
		assignment.left().$update((draft: any) => {
			draft.$trivia.with({ leading: ['/* c */'] });
		});
		const leaf = assignment.left();
		const [holder, word, item] = siteOf(leaf.$site);
		const arena = arenaRefOf(assignment)!.arena;
		const read = crossings(() => [arena.leafSide(holder!, word!, item!, 'leading', leaf.$link), arena.leafSide(holder!, word!, item!, 'trailing', leaf.$link)]);
		expect([shape(read.value[0]!), read.value[1]]).toEqual([['/* c */'], undefined]);
		expect(read.calls).toBe(0);
	});

	it("reads the unit sides of an edited record's copy", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn a() {}\n/* c */ ;\nfn b() {}\n');
		const rebuilt = root.$with.statements(...root.statements());
		const copy = rebuilt.$with.statements(...rebuilt.statements());
		expect(unitSidesOf(copy)!.map((unit) => ({ ...unit, leading: unit.leading === undefined ? undefined : shape(unit.leading) }))).toEqual([{ slot: '_statements', item: 1, leading: ['/* c */'] }]);
	});

	it("reads a copy's leaf site at a word the copy left alone", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const assignment = rs.build.assignmentExpression({ left: rs.build.identifier('a'), right: rs.build.identifier('b') });
		const leaf = assignment.left();
		const [, word, item] = siteOf(leaf.$site);
		leaf.$update((draft: any) => {
			draft.$trivia.with({ leading: ['/* c */'] });
		});
		const copy = assignment.$with.right(rs.build.identifier('c'));
		const { arena, at } = arenaRefOf(copy)!;
		expect(shape(arena.leafSide(at!, word!, item!, 'leading', copy.left().$link)!)).toEqual(['/* c */']);
		expect(String(copy.$render())).toBe('/* c */ a = c');
	});
});
