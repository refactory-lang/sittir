import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const rebuilt = [
	['a run of two blank lines between statements is kept', 'const   x  =  1;\n\n\nfoo( a,b );\n', 'const   x  =  1;\n\n\nfoo( a,b );\n'],
	['two blank lines above a leading comment are kept above it', 'a();\n\n\n// c\nb();\n', 'a();\n\n\n// c\nb();\n'],
	['a statement the source did not set apart gets no blank line', 'a();\nb();\n', 'a();\nb();\n'],
	['a blank line after a comment on the last row of a longer one is kept there alone', 'a(); /* t\n m */ /* lead */\n\nb();\n', 'a(); /* t\n m */ /* lead */\n\nb();\n'],
	['a blank line after a trailing comment is kept, a non-breaking space ahead of the comment', 'a();\u00a0/* c */\n\nb();\n', 'a(); /* c */\n\nb();\n'],
	['and so is one with a vertical tab there', 'a();\v/* c */\n\nb();\n', 'a(); /* c */\n\nb();\n']
] as const;

describe.each(['object', 'arena'] as const)('a list with separators writes each blank line once (%s storage)', (nodeStorage) => {
	it.each([
		['[a, // c\n\n  b];\n', '[a, // c\n\nb]'],
		['[a,\n\n  // c\n  b];\n', '[a,\n\n// c\nb]'],
		['[a,\n\n  // c\n\n  b];\n', '[a,\n\n// c\n\nb]'],
		['[a /* t */\n  ,\n\n  b];\n', '[a /* t */,\n\nb]'],
		['[a /* t */\r\n  ,\r\n\r\n  b];\r\n', '[a /* t */,\n\nb]'],
		['[a\n\n  ,\n  b];\n', '[a,\n\nb]'],
		['[a\n\n  ,\n\n\n  b];\n', '[a,\n\n\nb]'],
		['[a\n  ,\n  b];\n', '[a, b]'],
		['[a // c\n\n  , b];\n', '[a // c\n,\n\nb]'],
		['[a // c\r\n\r\n  , b];\r\n', '[a // c\n,\n\nb]']
	])('in %j with an item more, edited or built', async (source, expected) => {
		using engine = await createEngine(typescript, { nodeStorage });
		const [array] = engine.parse(source).$query().$descendants.ofType(typescript.kinds.Array);
		const kept = array!.$with.elements([...array!.elements()]).$render();
		expect(kept).toBe(String(array!.$render()));
		const more = [...array!.elements(), engine.build.identifier('z')] as never[];
		expect(array!.$with.elements(more).$render()).toBe(String(array!.$render()).replace(/]$/, ', z]'));
		const built = engine.build.array(...more).$render();
		expect(built).toBe(expected.replace(/]$/, ', z]'));
		expect(engine.parse(built).$errors).toEqual([]);
	});

	it('in a list of keywords, which is laid out anew with an item more', async () => {
		using engine = await createEngine(typescript, { nodeStorage });
		const [array] = engine.parse('[true // c\n\n\n  , null];\n').$query().$descendants.ofType(typescript.kinds.Array);
		expect(array!.$with.elements([...array!.elements(), engine.build.identifier('z')]).$render()).toBe('[true // c\n,\n\n\nnull, z]');
	});

	it('ends the line of a line comment whose item moved last', async () => {
		using engine = await createEngine(typescript, { nodeStorage });
		const [array] = engine.parse('[a // c\n\n  , b];\n').$query().$descendants.ofType(typescript.kinds.Array);
		const rebuilt = array!.$with.elements([...array!.elements()].reverse()).$render();
		expect(rebuilt).toBe('[b\n  , a // c\n  ]');
		expect(engine.parse(rebuilt).$errors).toEqual([]);
	});
});

describe.each(['object', 'arena'] as const)('a list writes the blank lines the source set an item apart with: all when it is edited, up to two when it is built (%s storage)', (nodeStorage) => {
	it.each(rebuilt)('%s', async (_, source, expected) => {
		using engine = await createEngine(typescript, { nodeStorage });
		const root = engine.parse(source);
		expect(root.$with.statements(...root.statements()).$render()).toBe(source);
		const more = [...root.statements(), engine.build.expressionStatement(engine.build.identifier('z'))] as never[];
		expect(root.$with.statements(...more).$render()).toBe(`${source}z;\n`);
		expect(engine.build.program({ statements: more }).$render()).toBe(`${expected}z;\n`);
	});
});
