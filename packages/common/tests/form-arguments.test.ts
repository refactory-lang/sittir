import { describe, expect, it, vi } from 'vitest';
import { inEngine, type EngineHandle } from '../src/engine-scope.ts';
import { formArgument, formConfig, isFormConfig, taggedContent } from '../src/utils.ts';
import { factoryNode } from './support/factory-node.ts';

const OWN = 7;
const HELD = 9;
const PINS = { operator: 1 };
const node = (type: number): object => factoryNode({ $type: type });

describe('isFormConfig tells the config of a form from its value', () => {
	const config = (input: unknown): boolean => isFormConfig(input, 'operand', OWN, PINS, (key) => key === 'trailing');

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
		const whole = node(OWN);
		expect(formConfig(whole, OWN, PINS)).toBe(whole);
	});

	it('passes on a config that was left out', () => {
		expect(formConfig(undefined, OWN, PINS)).toBeUndefined();
	});
});

describe('formArgument reads what a form holding one kind was given', () => {
	const build = vi.fn((...args: readonly unknown[]) => ({ built: args }));
	const read = (...args: readonly unknown[]): unknown => formArgument(args, HELD, build);

	it('keeps a node of that kind, and nothing, as they are', () => {
		const held = node(HELD);
		expect(read(held)).toBe(held);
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

describe('taggedContent names the one kind a wrapper holds at a place', () => {
	const LIST = 11;
	const tagged = (input: unknown): unknown => taggedContent(input, 'elements', OWN, LIST);

	it('tags a config that has no tag, given alone or in the config of the wrapper', () => {
		expect(tagged({ items: ['x'] })).toEqual({ $type: LIST, items: ['x'] });
		expect(tagged({ elements: { items: ['x'] } })).toEqual({ elements: { $type: LIST, items: ['x'] } });
		expect(tagged({ $type: OWN, elements: { items: ['x'] } })).toEqual({ $type: OWN, elements: { $type: LIST, items: ['x'] } });
	});

	it('hands on everything else as it is given', () => {
		const given = [node(LIST), node(OWN), { $type: HELD, items: ['x'] }, { elements: node(LIST) }, { elements: ['x'] }, { elements: { $type: HELD } }, {}, ['x'], 'x', 1, null, undefined];
		for (const input of given) expect(tagged(input)).toBe(input);
	});
});
