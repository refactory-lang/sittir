import { describe, expect, it } from 'vitest';
import { armsAfter } from '@semmetree/model/arms';
import { fillsSlot } from '../src/arm-check.ts';
import { wholeOr } from '../src/utils.ts';
import { factoryNode } from './support/factory-node.ts';

const NAME = 2;
const LIST = 3;

const name = () => factoryNode({ $type: NAME });

describe('what setting a slot does to the forms of a choice', () => {
	const forms = [
		[['names', 'type'], ['names', 'type']],
		[['embedded'], ['embedded']]
	] as const;
	const slice = [
		[['start', 'end'], []],
		[['start', 'end', 'capacity'], ['end', 'capacity']]
	] as const;

	it('keeps the filled slots an arm holding the filled one holds, and drops the emptied one', () => {
		expect(armsAfter<string>(forms, ['embedded'], 'type', true)).toEqual(['type']);
		expect(armsAfter<string>(forms, ['names', 'type'], 'type', true)).toEqual(['names', 'type']);
		expect(armsAfter<string>(slice, ['start', 'end'], 'capacity', true)).toEqual(['start', 'end', 'capacity']);
		expect(armsAfter<string>(forms, ['names', 'type'], 'type', false)).toEqual(['names']);
	});
});

describe('whether a value fills a slot', () => {
	it.each([[undefined], [null], [false], [0], [[]]])('%j does not', (value) => expect(fillsSlot(value)).toBe(false));
	it.each([[true], [1], [''], [[undefined]], [{}]])('%j does', (value) => expect(fillsSlot(value)).toBe(true));
});

describe('the arguments of a setter whose slot holds a wrapped list', () => {
	const args = (...values: unknown[]) => values as unknown as readonly never[];
	it('are the one node given where that is the list itself, and the arguments otherwise', () => {
		const list = factoryNode({ $type: LIST });
		const whole = (kind: number): boolean => kind === LIST;
		const items = args(name());
		const several = args(list, name());
		expect(wholeOr(args(list), whole)).toBe(list);
		expect(wholeOr(items, whole)).toBe(items);
		expect(wholeOr(several, whole)).toBe(several);
	});
});
