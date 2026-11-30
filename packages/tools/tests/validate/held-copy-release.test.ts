// A validator's held copy of a read node names each record by its coordinate,
// not by a handle. A built record holding such a copy, in a slot or on a side,
// holds a count of the read record of its own, so releasing the built record
// leaves the read tree as it was: its nodes still build, render and release, the
// parse's root keeps the count its handle holds, and the next parse runs. A side
// write that refuses an entry takes no count of any entry before it.
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { writeTrivia } from '@sittir/common/utils';
import { arenaRefOf } from '../../../common/src/built-ref.ts';
import python from '../../../python/src/index.ts';
import { disposeNativeEngines, loadSlotAccessorOf, materializeHoldingTree } from '../../src/validate/common.ts';

afterAll(disposeNativeEngines);

const accessorOf = await loadSlotAccessorOf('python');

type Node = { readonly $type: number; statements(): Node; [Symbol.dispose](): void };
type Engine = {
	parse(source: string, options?: object): { statements(): Node[] } & { [Symbol.dispose]?(): void };
	build: { module(input: object): Node; simpleStatements(input: object): Node; expressionStatement(input: unknown): Node; identifier(text: string): Node };
	render(node: unknown): unknown;
};

const SOURCE = 'x = f(1, 2)\n';

/** Builds `make`'s node, renders it, releases it and parses again, `rounds` times; answers the renders. */
function releaseRounds(engine: Engine, rounds: readonly (() => Node)[]): string[] {
	return rounds.map((make) => {
		const built = make();
		const text = String(engine.render(built));
		built[Symbol.dispose]();
		engine.parse('pass\n');
		return text;
	});
}

describe.each(['object', 'arena'] as const)('a held copy of a read node, built into a record under %s storage', (nodeStorage) => {
	it('leaves the read record held once the record holding the copy in a slot is released', async () => {
		using made = await createEngine(python, { nodeStorage });
		const engine = made as unknown as Engine;
		const simple = engine.parse(SOURCE, { depth: Infinity }).statements()[0]!;
		const texts = releaseRounds(engine, [
			() => engine.build.module({ statements: [materializeHoldingTree(simple, accessorOf)] }),
			() => engine.build.simpleStatements({ statements: materializeHoldingTree(simple.statements(), accessorOf) }),
			() => engine.build.simpleStatements({ statements: simple.statements() })
		]);
		expect(texts).toEqual(Array(3).fill(SOURCE));
	});

	it("leaves the parse's root its own count once the record holding a copy of the root on a side is released", async () => {
		using made = await createEngine(python, { nodeStorage });
		const engine = made as unknown as Engine;
		const root = engine.parse(SOURCE, { depth: Infinity });
		const holder = engine.build.expressionStatement(engine.build.identifier('a'));
		writeTrivia(holder, { leading: [materializeHoldingTree(root, accessorOf)] } as never);
		holder[Symbol.dispose]();
		expect(String(engine.render(root))).toBe(SOURCE);
	});
});

describe('a side of a built record naming a read record by its coordinate', () => {
	it('holds the read record, so releasing the built record leaves it held', async () => {
		using made = await createEngine(python, { nodeStorage: 'arena' });
		const engine = made as unknown as Engine;
		const elements = engine.parse(SOURCE, { depth: Infinity }).statements()[0]!.statements();
		const read = arenaRefOf(elements)!.at!;
		const sided = () => {
			const built = engine.build.expressionStatement(engine.build.identifier('a'));
			const { arena, at } = arenaRefOf(built)! as { arena: { writeSide(at: number, side: string, entries: readonly object[]): void }; at: number };
			arena.writeSide(at, 'leading', [{ $node: read, $type: elements.$type, $span: { start: 0, end: 11 } }]);
			return built;
		};
		expect(() => releaseRounds(engine, [sided, sided, () => engine.build.simpleStatements({ statements: elements })])).not.toThrow();
	});

	it('takes no count of an entry before one it refuses', async () => {
		using made = await createEngine(python, { nodeStorage: 'arena' });
		const engine = made as unknown as Engine;
		const root = engine.parse(SOURCE, { depth: Infinity });
		const elements = root.statements()[0]!.statements();
		const live = arenaRefOf(elements)!.at!;
		const other = engine.parse('y = 2\n', { depth: Infinity });
		const released = arenaRefOf(other)!.at!;
		other[Symbol.dispose]?.();
		type Kept = { writeSide(at: number, side: string, entries: readonly object[]): void; withKeptSides(sides: object, use: () => void): void; refuseReleased(at: number): void };
		const entries = [
			{ $node: live, $type: elements.$type, $span: { start: 0, end: 11 } },
			{ $node: released, $type: python.kinds.Module, $span: { start: 0, end: 6 } }
		];
		for (const write of [(arena: Kept, at: number) => arena.writeSide(at, 'leading', entries), (arena: Kept) => arena.withKeptSides({ leading: entries }, () => undefined)]) {
			const built = engine.build.expressionStatement(engine.build.identifier('a'));
			const { arena, at } = arenaRefOf(built)! as unknown as { arena: Kept; at: number };
			expect(() => write(arena, at)).toThrow(/was released/);
			built[Symbol.dispose]();
		}
		const { arena } = arenaRefOf(root)! as unknown as { arena: Kept };
		(root as { [Symbol.dispose]?(): void })[Symbol.dispose]?.();
		expect(() => arena.refuseReleased(live)).toThrow();
	});
});
