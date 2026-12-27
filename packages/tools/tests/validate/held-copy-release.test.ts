// A validator's held copy of a read node names each record by its coordinate,
// not by a handle. A built record holding such a copy in a slot holds a count of
// the read record, so releasing the built record leaves the read tree as it was:
// its nodes still build, render and release, and the next parse runs. On a side,
// a copy behaves as the handle it copies does, whether the side is a built
// record's or a read's, and whoever releases what. A side write that refuses an
// entry leaves every count as it was before the write.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { writeTrivia } from '../../../common/src/sides.ts';
import { arenaRefOf } from '../../../common/src/built-ref.ts';
import python from '../../../python/src/index.ts';
import { disposeNativeEngines, loadSlotAccessorOf, materializeHoldingTree } from '../../src/validate/common.ts';

afterAll(disposeNativeEngines);

const accessorOf = await loadSlotAccessorOf('python');

type Node = { readonly $type: number; readonly $trivia: { leading(): Node[] }; statements(): Node; [Symbol.dispose](): void };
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

	/** `attempt`'s answer, or the message it threw with its numbers blanked. */
	const outcome = (attempt: () => string): string => {
		try {
			return attempt();
		} catch (error) {
			return `threw ${(error as Error).message.replace(/\d+/g, 'N')}`;
		}
	};
	const placedForms = (root: object) => ({ handle: root, copy: materializeHoldingTree(root, accessorOf) });

	it('a copy of the parse root on a built record\'s side behaves as the root\'s handle there, once the record is released', async () => {
		const outcomes = await Promise.all((['handle', 'copy'] as const).map(async (form) => {
			using made = await createEngine(python, { nodeStorage });
			const engine = made as unknown as Engine;
			const root = engine.parse(SOURCE, { depth: Infinity });
			const holder = engine.build.expressionStatement(engine.build.identifier('a'));
			writeTrivia(holder, { leading: [placedForms(root)[form]] } as never);
			holder[Symbol.dispose]();
			return outcome(() => String(engine.render(root)));
		}));
		expect(outcomes[1]).toBe(outcomes[0]);
	});

	it("a copy of a comment on another read's side behaves as the comment's handle there, once the tree it came from is released", async () => {
		const outcomes = await Promise.all((['handle', 'copy'] as const).map(async (form) => {
			using made = await createEngine(python, { nodeStorage });
			const engine = made as unknown as Engine;
			const root = engine.parse(`# c\n${SOURCE}`, { depth: Infinity });
			const comment = root.statements()[0]!.$trivia.leading()[0]!;
			const holder = engine.parse('y = 2\n');
			(holder.statements()[0] as unknown as { $update(edit: (draft: any) => void): void }).$update((draft) => void draft.$trivia.with({ leading: [placedForms(comment)[form]] }));
			root[Symbol.dispose]?.();
			engine.parse('pass\n');
			return outcome(() => String(engine.render(holder)));
		}));
		expect(outcomes[1]).toBe(outcomes[0]);
		expect(outcomes[0]).toBe('# c\ny = 2\n');
	});
});

describe('a side of a built record naming a read record by its coordinate', () => {
	it('copies the comment there, so releasing the built record leaves the read one held', async () => {
		using made = await createEngine(python, { nodeStorage: 'arena' });
		const engine = made as unknown as Engine;
		const statement = engine.parse(`# c\n${SOURCE}`, { depth: Infinity }).statements()[0]!;
		const comment = statement.$trivia.leading()[0]!;
		const read = arenaRefOf(comment)!.at!;
		const sided = () => {
			const built = engine.build.expressionStatement(engine.build.identifier('a'));
			const { arena, at } = arenaRefOf(built)! as unknown as { arena: { writeSide(at: number, side: string, entries: readonly object[], holder: object): void }; at: number };
			arena.writeSide(at, 'leading', [{ $node: read, $type: comment.$type, $span: { start: 0, end: 3 } }], built);
			return built;
		};
		const texts = releaseRounds(engine, [sided, sided, () => engine.build.module({ statements: [statement] })]);
		expect(texts).toEqual(['# c\na', '# c\na', `# c\n${SOURCE}`]);
	});

	it('leaves every count as it was when it refuses a released record after taking others', async () => {
		using made = await createEngine(python, { nodeStorage: 'arena' });
		const engine = made as unknown as Engine;
		const root = engine.parse(SOURCE, { depth: Infinity });
		const elements = root.statements()[0]!.statements();
		const live = arenaRefOf(elements)!.at!;
		const owned = arenaRefOf(root)!.at!;
		const other = engine.parse('y = 2\n', { depth: Infinity });
		const released = arenaRefOf(other)!.at!;
		other[Symbol.dispose]?.();
		type Kept = { writeSide(at: number, side: string, entries: readonly object[], holder: object): void; withKeptSides(sides: object, use: () => void): void; refuseReleased(at: number): void };
		const entries = [
			{ $record: owned, $type: python.kinds.Module },
			{ $node: live, $type: elements.$type, $span: { start: 0, end: 11 } },
			{ $node: released, $type: python.kinds.Module, $span: { start: 0, end: 6 } }
		];
		for (const write of [(arena: Kept, at: number, holder: object) => arena.writeSide(at, 'leading', entries, holder), (arena: Kept) => arena.withKeptSides({ leading: entries }, () => undefined)]) {
			const built = engine.build.expressionStatement(engine.build.identifier('a'));
			const { arena, at } = arenaRefOf(built)! as unknown as { arena: Kept; at: number };
			expect(() => write(arena, at, built)).toThrow(/was released/);
			built[Symbol.dispose]();
		}
		const { arena } = arenaRefOf(root)! as unknown as { arena: Kept };
		expect(String(engine.render(root))).toBe(SOURCE);
		(root as { [Symbol.dispose]?(): void })[Symbol.dispose]?.();
		engine.parse('pass\n');
		expect(() => arena.refuseReleased(live)).toThrow();
		expect(() => arena.refuseReleased(owned)).toThrow();
	});

	it('frees every TextRef it wrote when it refuses a later text', async () => {
		using made = await createEngine(python, { nodeStorage: 'arena' });
		const engine = made as unknown as Engine;
		type Kept = { readonly format: { readonly textRef: { readonly lengthBits: number } }; writeSide(at: number, side: string, entries: readonly object[], holder: object): void; withKeptSides(sides: object, use: () => void): void; textRef(kind: number, text: string): number; dropCell(cell: number, list: boolean): void };
		const { format } = arenaRefOf(engine.build.expressionStatement(engine.build.identifier('b')))!.arena as unknown as Kept;
		const entries = [
			{ $type: python.kinds.Comment, $text: '# c' },
			{ $type: 2 ** (32 - format.textRef.lengthBits), $text: '# d' }
		];
		for (const write of [(arena: Kept, at: number, holder: object) => arena.writeSide(at, 'leading', entries, holder), (arena: Kept) => arena.withKeptSides({ leading: entries }, () => undefined)]) {
			const built = engine.build.expressionStatement(engine.build.identifier('a'));
			const { arena, at } = arenaRefOf(built)! as unknown as { arena: Kept; at: number };
			const written = vi.spyOn(arena, 'textRef');
			const dropped = vi.spyOn(arena, 'dropCell');
			expect(() => write(arena, at, built)).toThrow(/a TextRef's head holds a kind/);
			const placed = written.mock.results.flatMap((result) => (result.type === 'return' ? [result.value as number] : []));
			expect(placed.length).toBeGreaterThan(0);
			expect(dropped.mock.calls.map(([cell]) => cell >>> 2).sort()).toEqual(placed.sort());
			written.mockRestore();
			dropped.mockRestore();
			built[Symbol.dispose]();
		}
	});
});
