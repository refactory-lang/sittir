// A string literal stands in an expression as well as in a `#line` or
// `#pragma` directive, so it holds comments as any other expression does.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import language from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
describe.each(['object', 'arena'] as const)('a comment beside a string literal, in %s storage', (nodeStorage) => {
	const open = () => createEngine(language, { nodeStorage });
	const literalOf = (engine: Awaited<ReturnType<typeof open>>, root: any): any => [...root.$query().$descendants.ofType(engine.kinds.StringLiteral)][0];

	it('is read there', async () => {
		using engine = await open();
		const sideOf = (expression: string, side: 'leading' | 'trailing'): string[] =>
			literalOf(engine, engine.parse(`class A { string s = ${expression}; }\n`)).$trivia[side]().filter((entry: unknown) => typeof entry === 'object').map(String);
		expect(sideOf('1 + /* a */ "x"', 'leading')).toEqual(['/* a */']);
		expect(sideOf('"x" /* b */ + 1', 'trailing')).toEqual(['/* b */']);
	});

	it('is written there', async () => {
		using engine = await open();
		const root = engine.parse('class A { string s = "x"; }\n');
		literalOf(engine, root).$update((draft: any) => {
			draft.$trivia.leading = ['/* a */'];
			draft.$trivia.trailing = ['/* b */'];
		});
		expect(String(root)).toContain('string s = /* a */ "x" /* b */;');
	});

	it('is written on a copy of it', async () => {
		using engine = await open();
		const copy = literalOf(engine, engine.parse('class A { string s = "x"; }\n')).$trivia.with({ leading: ['/* a */'] });
		expect(String(copy)).toBe('/* a */ "x"');
	});
});
