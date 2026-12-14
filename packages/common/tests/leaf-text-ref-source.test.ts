import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../../rust/src/index.ts';

const SOURCE = 'fn main() { let answer = compute(41, "a string longer than thirteen"); }\n';

type SourceArena = { sourceOf(at: number, words?: ArrayLike<number>): number };

const arenaOf = (root: unknown): SourceArena => (root as { $tree: { arena: SourceArena } }).$tree.arena;

describe("a parsed leaf's first text takes its source from its TextRef", () => {
	it('reads no holder for a leaf a query returned', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse(SOURCE);
		const leaves = Array.from(root.$query().$descendants as Iterable<any>).filter((node) => typeof node.$text === 'function');
		const sourceOf = vi.spyOn(arenaOf(root), 'sourceOf');
		const texts = leaves.map((leaf) => leaf.$text());
		expect(texts).toEqual(expect.arrayContaining(['main', 'answer', 'compute', 'a string longer than thirteen']));
		expect(sourceOf).not.toHaveBeenCalled();
	});

	it('reads no holder for a leaf a slot accessor returned', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse(SOURCE);
		const fn = root.$query().$descendants.ofType(rust.kinds.FunctionItem).at(0);
		const sourceOf = vi.spyOn(arenaOf(root), 'sourceOf');
		expect(fn.name().$text()).toBe('main');
		expect(sourceOf).not.toHaveBeenCalled();
	});
});
