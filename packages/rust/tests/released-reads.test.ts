import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { recordOf } from '@sittir/common/utils';
import rust from '../src/index.ts';

type Node = { [member: string]: any } & Disposable;

const SOURCE = 'fn a() { x; }\nfn b() { y; }\nfn c() { z; }\n';
const RELEASED = /released|freed/;

const items = (root: Node): Node[] => root.statements();

async function arenaEngine(): Promise<Node> {
	return (await createEngine(rust, { nodeStorage: 'arena' })) as unknown as Node;
}

function heldElsewhere(rs: Node): { readonly root: Node; readonly kept: Node; readonly held: Node; readonly released: readonly Node[] } {
	const root = rs.parse(SOURCE);
	const [held, ...released] = items(root);
	const kept = rs.build.sourceFile({ statements: [held] });
	return { root, kept, held: held!, released };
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

describe('a view after its record is released, arena storage, its chunk held live by another tree', () => {
	it('a child accessor of a released root refuses', async () => {
		using rs = await arenaEngine();
		const { root, released } = heldElsewhere(rs);
		root[Symbol.dispose]();
		await nextTurn();
		expect(() => released[0]!.body()).toThrow(RELEASED);
	});

	it('a leaf text read of a released root refuses, read before or not', async () => {
		using rs = await arenaEngine();
		const { root, released } = heldElsewhere(rs);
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
		const { root, released } = heldElsewhere(rs);
		const name = released[0]!.name();
		root[Symbol.dispose]();
		expect(() => released[1]!.body()).toThrow(RELEASED);
		expect(() => name.$text()).toThrow(RELEASED);
	});

	it('a record still held elsewhere keeps answering', async () => {
		using rs = await arenaEngine();
		const { root, kept, held } = heldElsewhere(rs);
		const name = held.name();
		root[Symbol.dispose]();
		await nextTurn();
		expect([String(held.body().$render()), name.$text(), String(kept.$render())]).toEqual(['{ x; }', 'a', 'fn a() { x; }\n']);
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

	it('a cached read in the same job as the release that frees its chunk refuses', async () => {
		using rs = await arenaEngine();
		const root = rs.parse(SOURCE);
		const [first] = items(root);
		first!.body();
		root[Symbol.dispose]();
		expect(() => first!.body()).toThrow(RELEASED);
	});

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
