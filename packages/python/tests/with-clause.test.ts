import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const engines = {
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' }))
};

type Clause = 'WithClauseBare' | 'WithClauseParenthesized';
type Value = 'Identifier' | 'ParenthesizedExpression' | 'AsPattern' | 'Attribute' | 'BinaryOperator' | 'Tuple' | 'Subscript';

const forms: ReadonlyArray<readonly [head: string, clause: Clause, resources: readonly Value[]]> = [
	['(a)', 'WithClauseParenthesized', ['Identifier']],
	['(a,)', 'WithClauseParenthesized', ['Identifier']],
	['(a, b)', 'WithClauseParenthesized', ['Identifier', 'Identifier']],
	['((a))', 'WithClauseParenthesized', ['ParenthesizedExpression']],
	['((a), b)', 'WithClauseParenthesized', ['ParenthesizedExpression', 'Identifier']],
	['(a as t)', 'WithClauseParenthesized', ['AsPattern']],
	['a', 'WithClauseBare', ['Identifier']],
	['(a) as t', 'WithClauseBare', ['AsPattern']],
	['(a, b) as t', 'WithClauseBare', ['AsPattern']],
	['(a), b', 'WithClauseBare', ['ParenthesizedExpression', 'Identifier']],
	['(a).b', 'WithClauseBare', ['Attribute']],
	['(a) + b', 'WithClauseBare', ['BinaryOperator']],
	['(a, b)[0]', 'WithClauseBare', ['Subscript']],
	['(x := a)', 'WithClauseBare', ['ParenthesizedExpression']],
	['(x := a, b)', 'WithClauseBare', ['Tuple']],
	['(*a, b)', 'WithClauseBare', ['Tuple']]
];

describe.each(Object.entries(engines))('the parentheses after `with` hold the resources wherever they can, as in CPython (%s storage)', (_, engine) => {
	it.each(forms)('with %s: is a %s', (head, clause, resources) => {
		const root = engine.parse(`with ${head}:\n    pass\n`);
		expect(root.$errors).toHaveLength(0);
		const { $descendants } = root.$query();
		const [found, ...more] = [...$descendants.ofType(engine.kinds.WithClause)];
		expect(more).toEqual([]);
		expect(engine.kinds[found!.$type]).toBe(clause);
		expect([...$descendants.ofType(engine.kinds.WithItem)].map((item) => engine.kinds[(item.value() as { readonly $type: number }).$type])).toEqual(resources);
	});
});
