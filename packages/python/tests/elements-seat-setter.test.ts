import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const py = await createEngine(python);

const comparison = () => {
	const statement = py.parse('a < b < c\n').statements()[0]!;
	if (!py.is.simpleStatements(statement)) throw new Error('not a simple statement');
	const element = statement.statements()[0]!;
	if (!py.is.expressionStatement(element)) throw new Error('not an expression statement');
	const content = element.content();
	if (!py.is.comparisonOperator(content)) throw new Error('not a comparison');
	return content;
};

describe('an elements setter takes its elements, or one array of them', () => {
	it('rebuilds from spread elements', () => {
		const cmp = comparison();
		expect(String(py.render(cmp.$with.comparators(...cmp.comparators())))).toBe('a < b < c');
	});

	it('rebuilds from the array its read gives back', () => {
		const cmp = comparison();
		expect(String(py.render(cmp.$with.comparators(cmp.comparators())))).toBe('a < b < c');
	});

	it('refuses an array among its elements with a message naming both forms', () => {
		const cmp = comparison();
		const [first, ...rest] = cmp.comparators();
		const untyped = cmp.$with as unknown as { comparators(...items: unknown[]): unknown };
		expect(() => untyped.comparators(first, rest)).toThrow(/\$with\.comparators takes its elements, .* or one array of them/);
	});
});
