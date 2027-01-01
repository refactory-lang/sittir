import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

const rebuilt = [
	['the blank-line entry alone writes two blank lines for a run of two or more', 'import a\n\n\n\nimport b\n', 'import a\n\n\nimport b\n'],
	['the arm alone writes its two blank lines where the source had none', 'class A:\n    pass\nx = 1\n', 'class A:\n    pass\n\n\nx = 1\n'],
	['the entry and the arm on one gap write the larger', 'class A:\n    pass\n\nx = 1\n', 'class A:\n    pass\n\n\nx = 1\n'],
	['a run of four after a class writes the arm’s two', 'class A:\n    pass\n\n\n\n\nx = 1\n', 'class A:\n    pass\n\n\nx = 1\n'],
	['a blank line above an item’s leading comment is kept above it', 'x = 1\n\n# c\ny = 2\n', 'x = 1\n\n# c\ny = 2\n'],
	['a run of blank lines above an item’s leading comment is two blank lines', 'x = 1\n\n\n\n# c\ny = 2\n', 'x = 1\n\n\n# c\ny = 2\n'],
	['a blank line after an item’s trailing comment is kept', 'x = 1  # t\n\ny = 2\n', 'x = 1  # t\n\ny = 2\n'],
	['no blank line, none written', 'x = 1\ny = 2\n', 'x = 1\ny = 2\n']
] as const;

describe.each(['object', 'arena'] as const)('a list with an item more writes the blank lines the source set an item apart with: all when it is edited, up to two when it is built (%s storage)', (nodeStorage) => {
	it.each(rebuilt)('%s', async (_, source, expected) => {
		using engine = await createEngine(python, { nodeStorage });
		const root = engine.parse(source);
		const more = [...root.statements(), engine.build.identifier('z')] as never[];
		expect(root.$with.statements(...more).$render()).toBe(`${source}z\n`);
		expect(engine.build.module(...more).$render()).toBe(`${expected}z\n`);
	});

	it.each(rebuilt)('as many as there are, given its own items back: %s', async (_, source) => {
		using engine = await createEngine(python, { nodeStorage });
		const root = engine.parse(source);
		expect(root.$with.statements(...root.statements()).$render()).toBe(source);
	});

	it.each([
		['moved after another item', [0, 2, 1], 'a = 1\nc = 3\nb = 2\n'],
		['moved first', [2, 0, 1], 'c = 3\na = 1\nb = 2\n']
	] as const)('an item the source set apart takes the options’ gap once %s', async (_, order, expected) => {
		using engine = await createEngine(python, { nodeStorage });
		const root = engine.parse('a = 1\nb = 2\n\nc = 3\n');
		const statements = root.statements();
		expect(root.$with.statements(...order.map((at) => statements[at]!)).$render()).toBe(expected);
	});

	it.each(['x = 1 \\\n\ny = 2\n', 'x = 1 \\\r\n\r\ny = 2\r\n'])('a blank line under a line continuation is kept, so %j stays two statements', async (source) => {
		using engine = await createEngine(python, { nodeStorage });
		const root = engine.parse(source);
		const again = engine.parse(root.$with.statements(...root.statements()).$render());
		expect(again.$errors).toEqual([]);
		expect(again.statements()).toHaveLength(2);
	});

	it('an item the source set apart, rendered alone, opens with no blank line', async () => {
		using engine = await createEngine(python, { nodeStorage });
		expect(engine.parse('a = 1\n\nb = 2\n').statements()[1]!.$render()).toBe('b = 2');
	});

	it('in a block a rebuilt function body holds', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const root = engine.parse('def f():\n    a = 1\n\n\n    b = 2\n') as any;
		const [definition] = root.statements();
		const body = definition.body().$with.block(...definition.body().block());
		expect(root.$with.statements(definition.$with.body(body)).$render()).toBe('def f():\n    a = 1\n\n\n    b = 2\n');
	});
});
