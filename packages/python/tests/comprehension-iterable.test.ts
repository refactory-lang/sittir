import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const py = await sharedEngine(() => createEngine(python, { api: 'portable' }));
const direct = await sharedEngine(() => createEngine(python));
const rebuilt = (source: string): string => py.render(py.build.file(py.parse(source))).toString();

describe("a comprehension's `for` goes over one iterable", () => {
	it('reads it as one value', () => {
		expect(py.parse('[x for x in xs]\n').statements).toMatchObject([{ clauses: [{ $path: 'clause.comprehension.for', target: 'x', iterable: 'xs' }] }]);
		expect(rebuilt('[x for x in xs]\n')).toBe('[x for x in xs]\n');
	});

	it('is built from one value', () => {
		expect(direct.build.forInClause({ target: 'x', iterable: 'xs' }).$render().toString()).toBe('for x in xs');
	});

	it.each([
		'[x for x in a, b]\n',
		'[x for x in a,]\n',
		'[x for x in a, b,]\n',
		'{x for x in a, b}\n',
		'{x: 1 for x in a, b}\n',
		'(x for x in a, b)\n',
		'f(x for x in a, b)\n',
		'[x async for x in a, b]\n',
		'[x for x in lambda: 0]\n',
		'[x for x in y := z]\n'
	])('%s is refused', (source) => {
		expect(() => direct.parse(source, { errors: 'throw' })).toThrow();
	});

	it.each([
		'[x for x in (a, b)]\n',
		'[x for x in [a, b,]]\n',
		'[x for x in (lambda: 0)]\n',
		'[x for x in (y := z)]\n',
		'[x for x, y in z]\n',
		'[x for x, in z]\n',
		'[x for x in a or b if c]\n',
		'[x for x in not a]\n',
		'[x for x in a < b]\n',
		'[x for x in -a]\n',
		'[x for x in a.b(c)[d] for y in x if (b, c)]\n',
		'for x in a, b:\n    pass\n',
		'for x in lambda: 0:\n    pass\n'
	])('%s keeps its text', (source) => {
		expect(direct.parse(source, { errors: 'throw' }).$render().toString()).toBe(source);
	});
});

describe('a lambda has one kind', () => {
	it.each(['f = lambda: b\n', 'lambda x, y: x\n', 'lambda: (yield)\n'])('%s', (source) => {
		expect(direct.parse(source).$query().$descendants.ofType(direct.kinds.Lambda).at(0)).toBeDefined();
		expect(rebuilt(source)).toBe(source);
	});
});
