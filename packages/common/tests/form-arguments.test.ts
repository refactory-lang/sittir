import { describe, expect, it, vi } from 'vitest';
import { inEngine, type EngineHandle } from '../src/engine-scope.ts';
import { formArgument, formConfig, formItems, isFormConfig, SOURCE } from '../src/utils.ts';

const OWN = 7;
const HELD = 9;
const PINS = { operator: 1 };
const node = (type: number): object => ({ $type: type, [SOURCE]: 1 });

describe('isFormConfig tells the config of a form from its value', () => {
	const config = (input: unknown): boolean => isFormConfig(input, 'operand', OWN, PINS, ['trailing']);

	it('takes a plain object that names the slot, or only options, or nothing', () => {
		expect(config({ operand: 'x' })).toBe(true);
		expect(config({ operand: 'x', trailing: true })).toBe(true);
		expect(config({ trailing: true })).toBe(true);
		expect(config({})).toBe(true);
	});

	it('takes the config tagged with the form\'s own kind', () => {
		expect(config({ $type: OWN, operand: 'x' })).toBe(true);
	});

	it('reads a config of the own kind that gives what the form sets as the value: a whole node to hold', () => {
		expect(config({ $type: OWN, operator: 2, operand: 'x' })).toBe(false);
	});

	it('takes an untagged config that gives what the form sets, for the check that refuses it to see', () => {
		expect(config({ operator: 2, operand: 'x' })).toBe(true);
	});

	it('refuses a node, a config of another kind, a list, text and nothing', () => {
		for (const input of [node(OWN), { $type: HELD, operand: 'x' }, ['x'], 'x', undefined, null]) expect(config(input)).toBe(false);
	});
});

describe('formConfig hands the config to the check of the running engine', () => {
	it('admits every key but the ones the form sets, and returns the config', () => {
		const admit = vi.fn();
		const config = { operator: 2, operand: 'x' };
		expect(inEngine({ admit } as unknown as EngineHandle, () => formConfig(config, OWN, PINS))).toBe(config);
		expect(admit).toHaveBeenCalledExactlyOnceWith(OWN, [config], ['operand'], true);
	});

	it('checks nothing outside an engine or in one with no check', () => {
		const config = { operand: 'x' };
		expect(formConfig(config, OWN, PINS)).toBe(config);
		expect(inEngine({} as EngineHandle, () => formConfig(config, OWN, PINS))).toBe(config);
	});

	it('passes on a config that was left out', () => {
		expect(formConfig(undefined, OWN, PINS)).toBeUndefined();
	});
});

describe('formArgument reads what a form holding one kind was given', () => {
	const build = vi.fn((...args: readonly unknown[]) => ({ built: args }));
	const read = (...args: readonly unknown[]): unknown => formArgument(args, 'operand', OWN, HELD, build, PINS);

	it('keeps a node of that kind, the config, and nothing as they are', () => {
		const held = node(HELD);
		const config = { operand: held };
		expect(read(held)).toBe(held);
		expect(read(config)).toBe(config);
		expect(read()).toBeUndefined();
		expect(build).not.toHaveBeenCalled();
	});

	it('builds that kind from anything else, with its options', () => {
		const item = node(3);
		expect(read(item)).toEqual({ built: [item] });
		expect(read(item, item)).toEqual({ built: [item, item] });
		expect(read([item])).toEqual({ built: [[item]] });
		expect(read(node(HELD), { trailing: true })).toMatchObject({ built: [{ $type: HELD }, { trailing: true }] });
	});
});

describe('formItems reads what a form holding a list was given', () => {
	const read = (...items: readonly unknown[]): unknown => formItems(items, 'operands', OWN, PINS);

	it('takes the items one by one, as one array, or none', () => {
		expect(read('a', 'b')).toEqual(['a', 'b']);
		expect(read(['a', 'b'])).toEqual(['a', 'b']);
		expect(read()).toEqual([]);
	});

	it('takes the config that holds them', () => {
		const config = { operands: ['a'] };
		expect(read(config)).toBe(config);
	});

	it('reads one node as one item', () => {
		const item = node(HELD);
		expect(read(item)).toEqual([item]);
	});
});
