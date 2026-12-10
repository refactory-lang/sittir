import { describe, expect, it, vi } from 'vitest';
import rust from '../../rust/src/index.ts';
import * as span from '../src/span.ts';

vi.mock('../src/span.ts', async (importOriginal) => {
	const original = await importOriginal<typeof import('../src/span.ts')>();
	return { ...original, byteIndexTable: vi.fn(original.byteIndexTable) };
});

const NAME = 'café_名前';

type TextArena = { textRef(kind: number, text: string): { readonly at: number }; textOf(textRef: number): string };

describe("a source's byte index table", () => {
	it('is not built for a whole text, which no slice reads', async () => {
		using rs = await rust.createEngine({ nodeStorage: 'arena' });
		const arena = (rs.parse('fn a() {}\n') as unknown as { $tree: { arena: TextArena } }).$tree.arena;
		const { at } = arena.textRef(rust.kinds.Identifier, NAME);
		vi.mocked(span.byteIndexTable).mockClear();
		expect(arena.textOf(at)).toBe(NAME);
		expect(span.byteIndexTable).not.toHaveBeenCalled();
	});

	it("is built once, at the first slice of a read's source that is not ASCII", async () => {
		using rs = await rust.createEngine({ nodeStorage: 'arena' });
		const root: any = rs.parse(`fn ${NAME}() { let ${NAME}2 = 1; }\n`);
		vi.mocked(span.byteIndexTable).mockClear();
		const fn = root.$query().$descendants.ofType(rust.kinds.FunctionItem).at(0);
		expect(fn.name().$text()).toBe(NAME);
		expect(Array.from(root.$query().$descendants as Iterable<any>, (node) => (typeof node.$text === 'function' ? node.$text() : undefined))).toContain(`${NAME}2`);
		expect(span.byteIndexTable).toHaveBeenCalledTimes(1);
	});
});
