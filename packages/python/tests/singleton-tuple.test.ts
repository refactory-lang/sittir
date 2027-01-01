import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

const py = await createEngine(python);

describe('singleton tuple patterns', () => {
	it('builds a tuple pattern with its semantic comma', () => {
		expect(py.build.tuplePattern('x').$render().toString()).toBe('(x,)');
	});

	it.each(['(x,) = y\n', '() = y\n', '(x, y) = z\n', '(a, b, c) = xs\n'])('preserves the parsed form of %s', (source) =>
		expect(py.parse(source, { errors: 'throw' }).$render().toString()).toBe(source)
	);
	it('reads a target in parentheses without a comma as parentheses, never as a tuple', () => {
		const root = py.parse('(x) = y\n', { errors: 'throw' }).$query() as unknown as { $descendants: { ofType(kind: number): Iterable<unknown> } };
		expect([...root.$descendants.ofType(py.kinds.TuplePattern)]).toEqual([]);
		expect([...root.$descendants.ofType(py.kinds.ParenthesizedPattern)]).toHaveLength(1);
	});
});
