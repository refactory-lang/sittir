// A comment that ends a block or stands after a list's last item goes with the
// node it stands beside, wherever that one is put, in both storages, for a file
// that was read and for one a builder made of its parts.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { spanOf } from '../src/utils.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

const MADE: Readonly<Record<string, (root: any, file: (parts: object) => any) => any>> = {
	'that was read': (root) => root,
	'a builder made': (root, file) => file({ statements: [...root.statements()] })
};

describe.each(['object', 'arena'] as const)('a comment at an end, in %s storage', (nodeStorage) => {
	describe.each(Object.entries(MADE))('of a file %s', (_, made) => {
		it('ends the block it ends, before another statement and after one', async () => {
			using engine: any = await createEngine(python, { nodeStorage });
			const DEF = 'def f():\n    a()\n    # end\n';
			const root = made(engine.parse(`x = 1\n\n\n${DEF}`), engine.build.module);
			const [x, f] = root.statements();
			expect(String(root.$with.statements(f, x))).toBe(`${DEF}\n\nx = 1\n`);
			expect(String(root.$with.statements(x, f, x))).toBe(`x = 1\n\n\n${DEF}\n\nx = 1\n`);
			expect(String(root.$withEdits((draft: any) => void draft.statements.push(draft.statements[0])))).toBe(`x = 1\n\n\n${DEF}\n\nx = 1\n`);
		});

		it('ends an inner block', async () => {
			using engine: any = await createEngine(python, { nodeStorage });
			const root = made(engine.parse('if x:\n    a()\n    # end\nb()\n'), engine.build.module);
			const [branch, call] = root.statements();
			expect(String(root.$with.statements(call, branch, call))).toBe('b()\nif x:\n    a()\n    # end\nb()\n');
		});

		it("goes with a list's last item, and stays away without it", async () => {
			using engine: any = await createEngine(typescript, { nodeStorage });
			const root = made(engine.parse('type A = B<C, D /* d */>;\n'), engine.build.program);
			const value = root.statements()[0].value();
			const [c, d] = value.typeArguments();
			const given = (...items: unknown[]): string => String(value.$with.typeArguments(...items));
			expect([given(d, c), given(c), given(d), given(c, d, c)]).toEqual(['B<D /* d */, C>', 'B<C>', 'B<D /* d */>', 'B<C, D /* d */, C>']);
		});

		it("stays after a list's last comma, whatever stands in the list", async () => {
			using engine: any = await createEngine(rust, { nodeStorage });
			const read = (source: string): any => made(engine.parse(source), engine.build.sourceFile).statements()[0];
			const fn = read('fn f(a: A, b: B, /* d */) {}\n');
			const given = (...items: unknown[]): string => String(fn.$with.parameters(...items));
			const [x, y] = read('fn g(x: X, y: Y) {}\n').parameters();
			const [z] = read('fn g(z: Z,) {}\n').parameters();
			const [a, b] = fn.parameters();
			expect([given(x, y), given(z), given(a), given(a, b, x)]).toEqual(['x: X, y: Y', 'z: Z', 'a: A', 'a: A, b: B, x: X'].map((items) => `fn f(${items}, /* d */) {}`));
		});
	});

	it('has a place in the file until an edit changes the tree', async () => {
		using engine: any = await createEngine(rust, { nodeStorage });
		const root = engine.parse('fn f() {} // end\nfn g() {}\n');
		const commentOf = (): any => root.statements()[0].$trivia.trailing()[0];
		expect(spanOf(commentOf())).toEqual({ start: 10, end: 16 });
		root.$update((draft: any) => void (draft.statements[1].name = 'h'));
		expect([String(commentOf()), spanOf(commentOf())]).toEqual(['// end\n', undefined]);
		expect(String(root)).toBe('fn f() {} // end\nfn h() {}\n');
	});
});
