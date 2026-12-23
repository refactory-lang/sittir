import { describe, expect, it } from 'vitest';
import type { StructureRow } from '@sittir/types';
import { fillsSlot, refuseLostArm } from '../src/arm-check.ts';
import { wholeOr } from '../src/utils.ts';
import { factoryNode } from './support/factory-node.ts';

const FIELD = 1;
const NAME = 2;
const LIST = 3;

const row: StructureRow = { kind: 'field', arms: [[[['_names', 'names'], ['_type', 'type']], ['_names', '_type']], [[['_embedded', 'embedded']], ['_embedded']]] };
const field = (slots: Record<string, unknown>) => factoryNode({ $type: FIELD, _names: [], _type: undefined, _embedded: undefined, ...slots });
const name = () => factoryNode({ $type: NAME });

describe('an edit of a node that is one of several forms', () => {
	const named = field({ _names: [name()], _type: name() });
	const embedded = field({ _embedded: name() });
	const broken = field({ _type: name() });

	it('may keep the form or change it', () => {
		expect(() => refuseLostArm(named, field({ _names: [name()], _type: name() }), row)).not.toThrow();
		expect(() => refuseLostArm(named, embedded, row)).not.toThrow();
	});

	it('may not leave it with no form', () => {
		expect(() => refuseLostArm(named, broken, row)).toThrow("field: fills 'type', which no arm of its choice admits");
		expect(() => refuseLostArm(embedded, field({}), row)).toThrow("field: fills none of 'names', 'type', 'embedded', which no arm of its choice admits");
	});

	it('may change a node that had no form before it, as one read from broken source has none', () => {
		expect(() => refuseLostArm(broken, field({ _type: name() }), row)).not.toThrow();
	});

	it('asks nothing of a kind with one form', () => {
		expect(() => refuseLostArm(named, field({}), { kind: 'field' })).not.toThrow();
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
		const items = args(name());
		const several = args(list, name());
		expect(wholeOr(args(list), [LIST])).toBe(list);
		expect(wholeOr(items, [LIST])).toBe(items);
		expect(wholeOr(several, [LIST])).toBe(several);
	});
});
