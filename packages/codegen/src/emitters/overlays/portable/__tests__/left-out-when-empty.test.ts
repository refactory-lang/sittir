import { describe, expect, it } from 'vitest';
import { leftOutWhenEmpty } from '@semmetree/model/portable-table';

const step = (key: string, optional = false) => ({ key, ...(optional ? { optional: true as const } : {}) });

describe('the step an empty list leaves out', () => {
	it('is the inner container, where one around it may be left out too', () => {
		expect(leftOutWhenEmpty({ emptyContainer: true, steps: [step('alternative', true), step('statementList', true), step('items')] })).toBe(1);
	});

	it.each([
		['the route is not stamped', { steps: [step('alternative', true), step('statementList', true), step('items')] }],
		['one container alone may be left out', { emptyContainer: true as const, steps: [step('alternative', true), step('body'), step('statements')] }],
		['the list itself is what the inner container may lack', { emptyContainer: true as const, steps: [step('alternative', true), step('statements', true)] }]
	])('is none where %s', (_, route) => {
		expect(leftOutWhenEmpty(route)).toBeUndefined();
	});
});
