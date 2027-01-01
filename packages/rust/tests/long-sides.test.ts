// A node's own bytes are a slice whose length takes one more word from 65,534
// bytes on. Edits of a node on either side of that length read, print and let go
// of what they hold alike, also where the node is a list that keeps its own choice
// of a separator after its last item.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const LENGTHS = [65_533, 65_534, 65_535, 70_000];

/** `write` with a string literal in it that makes what it writes `length` bytes long. */
const ofLength = (length: number, write: (literal: string) => string): string => write(`"${'x'.repeat(length - write('""').length)}"`);

describe.each(['object', 'arena'] as const)('a node of %s storage whose bytes', (nodeStorage) => {
	describe.each(LENGTHS)('are %i', (length) => {
		it('is the text it was read from, and what each of two edits after another leaves of it', async () => {
			using engine: any = await createEngine(rust, { nodeStorage });
			const source = ofLength(length, (literal) => `fn f( a:A ) { b( 1,2 ); c(${literal}); }`);
			expect(source).toHaveLength(length);
			const root = engine.parse(`${source}\n\nfn g() {}\n`);
			expect(String(root.statements()[0])).toBe(source);
			const once = root.statements()[0].$with.name(engine.build.identifier('h'));
			const twice = once.$withEdits((draft: any) => void (draft.body.statements[0].content.expression.function = 'd'));
			root.$update((draft: any) => void (draft.statements[0].name = 'h'));
			root.$update((draft: any) => void (draft.statements[0].body.statements[0].content.expression.function = 'd'));
			const [renamed, edited] = [source.replace('fn f', 'fn h'), source.replace('fn f', 'fn h').replace(' b(', ' d(')];
			expect([once, twice, root].map(String)).toEqual([renamed, edited, `${edited}\n\nfn g() {}\n`]);
			engine.release(root);
			expect([once, twice].map(String)).toEqual([renamed, edited]);
		});

		it.each([
			['a separator after its last item', ', ', ','],
			['none after it', ' , ', '']
		])('is a list with %s, which it keeps with another item', async (_, gap, end) => {
			using engine: any = await createEngine(rust, { nodeStorage });
			const list = ofLength(length, (literal) => `(${literal}${gap}b${end})`);
			const root = engine.parse(`fn f() { g${list}; }\n`);
			const argumentsOf = (): any => root.statements()[0].body().statements()[0].content().expression().arguments();
			const [literal, b] = argumentsOf();
			const text = String(literal);
			const renamed = root.$withEdits((draft: any) => void (draft.statements[0].body.statements[0].content.expression.arguments[1] = 'c'));
			expect(String(renamed)).toBe(`fn f() { g${list.replace(`b${end})`, `c${end})`)}; }\n`);
			root.$update((draft: any) => void draft.statements[0].body.statements[0].content.expression.arguments.push(b));
			expect(String(root)).toBe(`fn f() { g(${text}${gap}b, b${end}); }\n`);
		});
	});

	it('are of any length holds nothing once it is released', async () => {
		if (nodeStorage === 'object') return;
		using engine: any = await createEngine(rust, { nodeStorage });
		const held = (length: number): number => {
			const root = engine.parse(`${ofLength(length, (literal) => `fn f() { c(${literal}); }`)}\n`);
			root.$update((draft: any) => void (draft.statements[0].name = 'h'));
			const copy = root.statements()[0].$with.name(engine.build.identifier('i'));
			String(copy);
			engine.release(root);
			engine.release(copy);
			return engine.diagnostics.arenaMemory().live;
		};
		expect(LENGTHS.map(held)).toEqual(LENGTHS.map(() => 0));
	});
});
