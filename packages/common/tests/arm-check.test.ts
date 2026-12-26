import { describe, expect, it } from 'vitest';
import { armsAfter, armsLostBy } from '@sittir/model/arms';
import type { StructureRow } from '@sittir/types';
import { fillsSlot, refuseLostArm } from '../src/arm-check.ts';
import type { EngineHandle } from '../src/engine-scope.ts';
import { wholeOr } from '../src/utils.ts';
import { factoryNode } from './support/factory-node.ts';

const FIELD = 1;
const NAME = 2;
const LIST = 3;

const row: StructureRow = { kind: 'field', arms: [[[['_names', 'names'], ['_type', 'type']], ['_names', '_type']], [[['_embedded', 'embedded']], ['_embedded']]] };
const handle = (structure: Record<number, StructureRow>) => ({ structure }) as unknown as EngineHandle;
const engine = handle({ [FIELD]: row });
const field = (slots: Record<string, unknown>) => factoryNode({ $type: FIELD, _names: [], _type: undefined, _embedded: undefined, ...slots });
const name = () => factoryNode({ $type: NAME });

describe('a setter that can leave a node in none of its forms', () => {
	const named = field({ _names: [name()], _type: name() });
	const embedded = field({ _embedded: name() });
	const broken = field({ _type: name() });

	it('may not empty a slot the form of the node needs', () => {
		expect(() => refuseLostArm(named, engine, '_names', false)).toThrow("field: fills 'type', which no arm of its choice admits");
		expect(() => refuseLostArm(embedded, engine, '_embedded', false)).toThrow("field: fills none of 'names', 'type', 'embedded', which no arm of its choice admits");
	});

	it('may empty a slot the form of the node does not hold', () => {
		expect(() => refuseLostArm(embedded, engine, '_names', false)).not.toThrow();
	});

	it('may fill a slot only where the slot its form also needs is filled', () => {
		expect(() => refuseLostArm(named, engine, '_type', true)).not.toThrow();
		expect(() => refuseLostArm(named, engine, '_embedded', true)).not.toThrow();
		expect(() => refuseLostArm(embedded, engine, '_type', true)).toThrow("field: fills 'type', which no arm of its choice admits");
	});

	it('may change a node that had no form before it, as one read from broken source has none', () => {
		expect(() => refuseLostArm(broken, engine, '_type', false)).not.toThrow();
		expect(() => refuseLostArm(broken, engine, '_type', true)).not.toThrow();
	});

	it('asks nothing of a kind with one form, or of a node no engine built', () => {
		expect(() => refuseLostArm(named, handle({ [FIELD]: { kind: 'field' } }), '_names', false)).not.toThrow();
		expect(() => refuseLostArm(named, undefined, '_names', false)).not.toThrow();
	});
});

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

	it('can lose the form by emptying a slot an arm needs, unless another arm admits what is left', () => {
		expect(armsLostBy<string>(forms, 'embedded')).toEqual({ emptied: true, filled: false });
		expect(armsLostBy<string>([[['body'], ['body']], [[], []]], 'body')).toEqual({ emptied: false, filled: false });
	});

	it('can lose the form by filling a slot whose arm needs another, and names the one that tells', () => {
		expect(armsLostBy<string>(forms, 'type')).toEqual({ emptied: true, filled: true, beside: 'names' });
		expect(armsLostBy<string>(slice, 'capacity')).toEqual({ emptied: false, filled: true, beside: 'end' });
		expect(armsLostBy<string>(slice, 'end')).toEqual({ emptied: true, filled: false });
		expect(armsLostBy<string>(slice, 'start')).toEqual({ emptied: false, filled: false });
	});

	it('answers for an arm of many optional slots without trying each set of them', () => {
		const optional = Array.from({ length: 60 }, (_, at) => `option${at}`);
		const wide = [
			[['name', 'type', ...optional], ['name', 'type']],
			[['embedded', ...optional], ['embedded']]
		] as const;
		expect(armsLostBy<string>(wide, 'type')).toEqual({ emptied: true, filled: true, beside: 'name' });
		expect(armsLostBy<string>(wide, 'option7')).toEqual({ emptied: false, filled: false });
	});

	it('names no slot where no one slot tells', () => {
		const either = [
			[['a', 'x'], ['a', 'x']],
			[['b', 'x'], ['b', 'x']],
			[['c'], ['c']]
		] as const;
		expect(armsLostBy<string>(either, 'x')).toEqual({ emptied: true, filled: true });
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
