import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const SOURCE = 'def f(a, b,):\n    pass\n';

describe.each(['object', 'arena'] as const)("a list slot's setter takes its items or one array of them (%s storage)", (nodeStorage) => {
	it('takes the items', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const fn = engine.parse(SOURCE).statements()[0] as T.FunctionDefinition.Parsed;
		expect(fn.$with.parameters(...fn.parameters(), engine.build.identifier('c')).$render()).toBe('def f(a, b, c,):\n    pass');
	});

	it('takes one array of the items', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const fn = engine.parse(SOURCE).statements()[0] as T.FunctionDefinition.Parsed;
		expect(fn.$with.parameters([...fn.parameters(), engine.build.identifier('c')]).$render()).toBe('def f(a, b, c,):\n    pass');
	});

	it('takes its options before the items, as its builder does', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const fn = engine.parse(SOURCE).statements()[0] as T.FunctionDefinition.Parsed;
		const [first, second] = fn.parameters();
		expect(fn.$with.parameters({ delimiter: Delimiter.None }, first!, second!).$render()).toBe('def f(a, b):\n    pass');
		expect(fn.$with.parameters({ delimiter: Delimiter.Trailing }, first!).$render()).toBe('def f(a,):\n    pass');
	});

	it('takes its options before one array of the items, as its builder does', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const fn = engine.parse(SOURCE).statements()[0] as T.FunctionDefinition.Parsed;
		const [first, second] = fn.parameters();
		expect(fn.$with.parameters({ delimiter: Delimiter.None }, [first!, second!]).$render()).toBe('def f(a, b):\n    pass');
		expect(fn.$with.parameters({ delimiter: Delimiter.Trailing }, [first!]).$render()).toBe('def f(a,):\n    pass');
	});

	it('builds a listed slot from its options and items, as its builder does', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const cls = engine.parse('class C(a, b):\n    pass\n').statements()[0] as T.ClassDefinition.Parsed;
		const base = engine.build.identifier('a');
		expect(cls.$with.superclasses({ delimiter: Delimiter.Trailing }, base).$render()).toBe('class C(a,):\n    pass');
		expect(cls.$with.superclasses({ delimiter: Delimiter.Trailing }, [base]).$render()).toBe('class C(a,):\n    pass');
	});

	it('takes back the value read from the slot, keeping the source', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const fn = engine.parse(SOURCE).statements()[0] as T.FunctionDefinition.Parsed;
		expect(fn.$with.parameters(fn.parameters()).$render()).toBe(fn.$render());
		expect(fn.$render()).toBe('def f(a, b,):\n    pass');
	});
});

const COMPREHENSION = '[x for x in y if z]\n';

const comprehensionOf = (engine: { parse(source: string): { statements(): readonly unknown[] } }): T.ListComprehension.Parsed =>
	((engine.parse(COMPREHENSION).statements()[0] as T.SimpleStatements.Parsed)[0] as T.ExpressionStatement.Parsed).content() as T.ListComprehension.Parsed;

describe.each(['object', 'arena'] as const)("a slot whose wrapper chain ends in a repeated slot takes its items or one array of them (%s storage)", (nodeStorage) => {
	it('takes the items', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [loop] = comprehensionOf(engine).clauses();
		expect(comprehensionOf(engine).$with.clauses(loop).$render()).toBe('[x for x in y]');
	});

	it('takes one array of the items', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [loop] = comprehensionOf(engine).clauses();
		expect(comprehensionOf(engine).$with.clauses([loop]).$render()).toBe('[x for x in y]');
	});

	it('takes back the value read from the slot, keeping the source', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const comprehension = comprehensionOf(engine);
		expect(comprehension.$with.clauses(comprehension.clauses()).$render()).toBe('[x for x in y if z]');
	});
});

describe.each(['object', 'arena'] as const)("a kind's own repeated slot takes its items or one array of them (%s storage)", (nodeStorage) => {
	it('takes back the value read from the slot, keeping the source', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const module = engine.parse('a = 1\nb = 2\n');
		expect(module.$with.statements(module.statements()).$render()).toBe(module.$render());
	});

	it('takes one array of the items', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const module = engine.parse('a = 1\nb = 2\n');
		const [first] = module.statements();
		expect(module.$with.statements([first!]).$render()).toBe(module.$with.statements(first!).$render());
		expect(module.$with.statements([first!]).$render()).toBe('a = 1\n');
	});
});
