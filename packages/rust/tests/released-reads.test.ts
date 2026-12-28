import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { recordOf } from '@sittir/common/utils';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import rust from '../src/index.ts';

type Node = { [member: string]: any } & Disposable;

const SOURCE = 'fn a() { x; }\nfn b() { y; }\nfn c() { z; }\n';
const RELEASED = /released|freed/;

const items = (root: Node): Node[] => root.statements();

async function arenaEngine(): Promise<Node> {
	return (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
}

function copiedElsewhere(rs: Node): { readonly root: Node; readonly kept: Node; readonly copied: Node; readonly released: readonly Node[] } {
	const root = rs.parse(SOURCE);
	const [copied, ...released] = items(root);
	const kept = rs.build.sourceFile({ statements: [copied] });
	return { root, kept, copied: copied!, released };
}

async function sameAddressAfterReuse(rs: Node, at: number): Promise<Node> {
	for (let n = 0; n < 1 << 20; n++) {
		const fresh = rs.parse(SOURCE);
		if (recordOf(fresh) === at) return fresh;
		fresh[Symbol.dispose]();
		if (n % 4096 === 0) await nextTurn();
	}
	throw new Error(`no parse came back to address ${at}`);
}

describe('a view after its file is released, arena storage, a copy of one of the file\'s nodes in another tree', () => {
	it('a child accessor of a released root refuses', async () => {
		using rs = await arenaEngine();
		const { root, released } = copiedElsewhere(rs);
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => released[0]!.body()).toThrow(RELEASED);
	});

	it('a leaf text read of a released root refuses, read before or not', async () => {
		using rs = await arenaEngine();
		const { root, released } = copiedElsewhere(rs);
		const unread = released[0]!.name();
		const read = released[1]!.name();
		expect(read.$text()).toBe('c');
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => unread.$text()).toThrow(RELEASED);
		expect(() => read.$text()).toThrow(RELEASED);
	});

	it('a read in the same job as the release refuses', async () => {
		using rs = await arenaEngine();
		const { root, released } = copiedElsewhere(rs);
		const name = released[0]!.name();
		root[Symbol.dispose]();
		expect(() => released[1]!.body()).toThrow(RELEASED);
		expect(() => name.$text()).toThrow(RELEASED);
		expect(() => released[0]!.$query()).toThrow(RELEASED);
		expect(() => rs.query(name)).toThrow(RELEASED);
	});

	it("a released record's trivia refuses, read or written", async () => {
		using rs = await arenaEngine();
		const { root, released } = copiedElsewhere(rs);
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => released[0]!.$trivia.leading()).toThrow(RELEASED);
		expect(() => released[0]!.body().$trivia.inner()).toThrow(RELEASED);
		expect(() => released[1]!.$trivia.with({ trailing: ['// c'] })).toThrow(RELEASED);
	});

	it("a released leaf's trivia, render and query refuse, its trivia read or written", async () => {
		using rs = await arenaEngine();
		const { root, released } = copiedElsewhere(rs);
		const name = released[0]!.name();
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => name.$trivia.leading()).toThrow(RELEASED);
		expect(() => name.$update((draft: Node) => void draft.$trivia.with({ trailing: ['// c'] }))).toThrow(RELEASED);
		expect(() => String(name.$render())).toThrow(RELEASED);
		expect(() => rs.query(name)).toThrow(RELEASED);
	});

	it.each([
		['at once', 0],
		['once the arena has freed and reused chunks', 2000]
	])("the copy answers with its source's text, and the node it was made from refuses, %s", async (_, others) => {
		using rs = await arenaEngine();
		const { root, kept, copied } = copiedElsewhere(rs);
		const [own] = items(kept);
		const names = [own!, copied].map((node) => node.name());
		expect(names.map((name) => name.$text())).toEqual(['a', 'a']);
		root[Symbol.dispose]();
		await nextTurn();
		for (let n = 0; n < others; n++) rs.parse(`fn q${n}() { w${n}; }\n`)[Symbol.dispose]();
		await nextTurn();
		expect([names[0].$text(), items(kept)[0]!.name().$text(), String(own!.body().$render()), String(kept.$render())]).toEqual(['a', 'a', '{ x; }', 'fn a() { x; }\n']);
		expect(() => names[1].$text()).toThrow(RELEASED);
		expect(() => copied.body()).toThrow(RELEASED);
	});
});

describe('a view after its chunk is freed, arena storage', () => {
	it("a view kept past its chunk's free refuses", async () => {
		using rs = await arenaEngine();
		const root = rs.parse(SOURCE);
		const [first] = items(root);
		const name = first!.name();
		expect(name.$text()).toBe('a');
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => first!.body()).toThrow(RELEASED);
		expect(() => name.$text()).toThrow(RELEASED);
	});

	it("a leaf's trivia read past its chunk's free refuses", async () => {
		using rs = await arenaEngine();
		const root = rs.parse(SOURCE);
		const name = items(root)[0]!.name();
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => name.$trivia.leading()).toThrow(RELEASED);
	});

	it("a built leaf's text and trivia refuse once its holder is released", async () => {
		using rs = await arenaEngine();
		const fn = rs.build.functionItem({ name: rs.build.identifier('f'), parameters: rs.build.parameters(), body: rs.build.block() });
		const name = fn.name();
		fn[Symbol.dispose]();
		await nextTurn();
		expect(() => name.$text()).toThrow(RELEASED);
		expect(() => name.$trivia.leading()).toThrow(RELEASED);
		expect(() => name.$update((draft: Node) => void draft.$trivia.with({ leading: ['// c'] }))).toThrow(RELEASED);
	});

	it.each([
		['a builder', (rs: Node) => rs.build.functionItem({ name: rs.build.identifier('f'), parameters: rs.build.parameters(), body: rs.build.block() })],
		[
			"a read's same-value edit",
			(rs: Node) => {
				const fn = items(rs.parse(SOURCE))[0]!;
				return fn.$with.name(fn.name());
			}
		]
	] as const)("a leaf %s placed refuses to be placed or rendered once its holder is released, as its text does", async (_, holder) => {
		using rs = await arenaEngine();
		const fn = holder(rs);
		const name = fn.name();
		fn[Symbol.dispose]();
		await nextTurn();
		expect(() => name.$text()).toThrow(RELEASED);
		expect(() => String(name.$render())).toThrow(RELEASED);
		expect(() => rs.build.functionItem({ name, parameters: rs.build.parameters(), body: rs.build.block() })).toThrow(RELEASED);
	});

	it('a built leaf read before its engine is disposed refuses after', async () => {
		const rs = await arenaEngine();
		const fn = rs.build.functionItem({ name: rs.build.identifier('f'), parameters: rs.build.parameters(), body: rs.build.block() });
		const name = fn.name();
		expect(name.$text()).toBe('f');
		rs[Symbol.dispose]();
		expect(() => name.$text()).toThrow(RELEASED);
	});

	it('a parsed leaf read before its engine is disposed refuses after', async () => {
		const rs = await arenaEngine();
		const name = items(rs.parse(SOURCE))[0]!.name();
		expect(name.$text()).toBe('a');
		rs[Symbol.dispose]();
		expect(() => name.$text()).toThrow(RELEASED);
	});

	it('a record view read before its engine is disposed refuses after', async () => {
		const rs = await arenaEngine();
		const [first] = items(rs.parse(SOURCE));
		first!.body();
		rs[Symbol.dispose]();
		expect(() => first!.body()).toThrow(RELEASED);
	});

	it('a cached read in the same job as the release that frees its chunk refuses', async () => {
		using rs = await arenaEngine();
		const root = rs.parse(SOURCE);
		const [first] = items(root);
		first!.body();
		root[Symbol.dispose]();
		expect(() => first!.body()).toThrow(RELEASED);
	});

	it("a leaf kept past its chunk's free refuses its trivia, render and query once the address is reused", async () => {
		using rs = await arenaEngine();
		const stale = rs.parse(SOURCE);
		const at = recordOf(stale)!;
		const staleName = items(stale)[0]!.name();
		stale[Symbol.dispose]();
		await nextTurn();
		const fresh = await sameAddressAfterReuse(rs, at);
		expect(recordOf(fresh)).toBe(at);
		expect(() => staleName.$trivia.leading()).toThrow(RELEASED);
		expect(() => String(staleName.$render())).toThrow(RELEASED);
		expect(() => rs.query(staleName)).toThrow(RELEASED);
	}, 120_000);

	it('a stale view is not $equals the record at its reused address, and two views of a live record are', async () => {
		using rs = await arenaEngine();
		const stale = rs.parse(SOURCE);
		const at = recordOf(stale)!;
		const staleName = items(stale)[0]!.name();
		stale[Symbol.dispose]();
		await nextTurn();
		const fresh = await sameAddressAfterReuse(rs, at);
		const freshItem = items(fresh)[0]!;
		const freshName = freshItem.name();
		expect([stale.$equals(fresh), fresh.$equals(stale), staleName.$equals(freshName), freshName.$equals(staleName)]).toEqual([false, false, false, false]);
		const queried = fresh.$query().$descendants.ofType(rs.kinds.FunctionItem).at(0);
		expect([queried === freshItem, queried.$equals(freshItem), freshItem.$equals(queried)]).toEqual([false, true, true]);
	}, 120_000);
});

describe('the release count across a side written over, arena storage', () => {
	type SideWriter = { readonly releaseCount: number; writeSide(at: number, side: 'leading' | 'trailing', entries: readonly object[], holder: object): void };
	const builtFn = (rs: Node, name: string): Node => rs.build.functionItem({ name: rs.build.identifier(name), parameters: rs.build.parameters(), body: rs.build.block() });

	it('a side written over that keeps every row it held leaves the count', async () => {
		using rs = await arenaEngine();
		const fn = builtFn(rs, 'f').$trivia.with({ leading: [rs.build.comment(' a')] });
		const name = fn.name();
		expect(name.$text()).toBe('f');
		const { arena, at } = arenaRefOf(fn)! as unknown as { arena: SideWriter; at: number };
		const count = arena.releaseCount;
		const held = builtFn(rs, 'g');
		arena.writeSide(at, 'trailing', [{ $record: arenaRefOf(held)!.at, $handle: held, $type: rs.kinds.FunctionItem }], fn);
		expect(arena.releaseCount).toBe(count);
		expect([name.$text(), fn.$trivia.leading().length, fn.$trivia.trailing().length]).toEqual(['f', 1, 1]);
	});

	it('a view of a record a row held refuses once a later write drops the row, an earlier write over having kept it', async () => {
		using rs = await arenaEngine();
		const fn = builtFn(rs, 'f');
		const held = builtFn(rs, 'g');
		const name = held.name();
		const { arena, at } = arenaRefOf(fn)! as unknown as { arena: SideWriter; at: number };
		arena.writeSide(at, 'leading', [{ $record: arenaRefOf(held)!.at, $handle: held, $type: rs.kinds.FunctionItem }], fn);
		expect(name.$text()).toBe('g');
		const other = builtFn(rs, 'h');
		arena.writeSide(at, 'trailing', [{ $record: arenaRefOf(other)!.at, $handle: other, $type: rs.kinds.FunctionItem }], fn);
		arena.writeSide(at, 'leading', [], fn);
		expect(() => name.$text()).toThrow(RELEASED);
		expect(fn.$trivia.trailing()).toHaveLength(1);
	});
});
