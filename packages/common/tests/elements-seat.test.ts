import { describe, expect, it } from 'vitest';
import { elementsWith } from '../src/utils.ts';

const seat = () => {
	const seated: unknown[][] = [];
	const spec = { slot: 'comparators', keys: (key: string) => key === 'operators' || key === 'primaryExpression', make: ((config: unknown) => ({ $type: 9, config })) as (config: never) => unknown };
	const set = (...items: unknown[]) => (seated.push(items), 'rebuilt');
	const node: { readonly $type: number; readonly $with: { readonly comparators: (...args: unknown[]) => unknown } } = { $type: 1, $with: { comparators: (...args: unknown[]) => elementsWith(node, args, spec, set) } };
	return { node, seated };
};

describe('elementsWith as a node setter', () => {
	it('builds each config object among the rest arguments and passes nodes through', () => {
		const { node, seated } = seat();
		const built = { $type: 9 };
		expect(node.$with.comparators(built, { operators: '<' })).toBe('rebuilt');
		expect(seated).toEqual([[built, { $type: 9, config: { operators: '<' } }]]);
	});

	it('takes one array of its elements in place of them', () => {
		const { node, seated } = seat();
		const built = { $type: 9 };
		expect(node.$with.comparators([built, { operators: '<' }])).toBe('rebuilt');
		expect(seated).toEqual([[built, { $type: 9, config: { operators: '<' } }]]);
	});

	it('refuses an array among its elements, naming both forms it takes', () => {
		const { node, seated } = seat();
		expect(() => node.$with.comparators({ $type: 9 }, [{ $type: 9 }])).toThrow(
			'$with.comparators takes its elements, $with.comparators(a, b), or one array of them, $with.comparators([a, b]); an element is never an array'
		);
		expect(seated).toEqual([]);
	});
});
