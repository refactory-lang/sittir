import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const py = await sharedEngine(() => createEngine(python));
const K = py.kinds;

const SOURCE = [
	'def plain(x): pass',
	'def typed(x: int, y=1): pass',
	'def other(y: str): pass',
	'def rest(*x): pass',
	'def none(): pass',
	''
].join('\n');

const functions = () => py.parse(SOURCE).$query().$descendants.ofType(K.FunctionDefinition);
const namesOf = (found: Iterable<{ name(): { $text(): string } }>): string[] => [...found].map((fn) => fn.name().$text());

describe('some item of a slot', () => {
	it('without a condition, holds when the slot has an item', () => {
		expect(namesOf(functions().where((f) => f.parameters.some()))).toEqual(['plain', 'typed', 'other', 'rest']);
		expect(namesOf(functions().where((f) => f.parameters.some().not()))).toEqual(['none']);
	});

	it('tests a slot that only some of the kinds an item can be have', () => {
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('x'))))).toEqual(['typed']);
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.type.eq('str'))))).toEqual(['other']);
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.pattern.eq('x'))))).toEqual(['rest']);
	});

	it('asks one item to meet the whole condition, where two calls can be met by two items', () => {
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('y').and(p.type.eq('int')))))).toEqual([]);
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('y')).and(f.parameters.some((p) => p.type.eq('int')))))).toEqual(['typed']);
	});

	it('takes alternatives that read slots of different kinds', () => {
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('x').or(p.pattern.eq('x')))))).toEqual(['typed', 'rest']);
	});

	it('steps into an item of an item', () => {
		const calls = py.parse('f(g(a))\nf(h(a))\nf(g)\n').$query().$descendants.ofType(K.Call);
		const found = [...calls.where((c) => c.arguments.some((list) => list.arguments.some((held) => held.callee.eq('g'))))];
		expect(found).toHaveLength(1);
		expect(found[0]!.$equals(calls.find()!)).toBe(true);
	});

	it('asks an item of an item for what only some of the kinds in between can hold', () => {
		const returns = (values: string) => py.parse(`def f():\n    return ${values}\n`).$query().$descendants.ofType(K.ReturnStatement);
		const found = (condition: Parameters<ReturnType<typeof returns>['where']>[0]) => ['[1.0j]', '(1.0j, 2)', '{1.0j}', '[1.0]', '{}', '{1: 2}', '[]'].filter((values) => returns(values).where(condition).find() !== undefined);
		const holding = ['[1.0j]', '(1.0j, 2)', '{1.0j}'];
		expect(found((r) => r.expressions.some((e) => e.elements.is('imaginary')))).toEqual(holding);
		expect(found((r) => r.expressions.some((e) => e.elements.some((i) => i.is('imaginary'))))).toEqual(holding);
		expect(found((r) => r.expressions.some((e) => e.elements.some((i) => i.key.eq('1'))))).toEqual(['{1: 2}']);
		expect(() => found((r) => r.expressions.some((e: any) => e.elements.some((i: any) => i.nothing.eq('1'))))).toThrow(/nothing is not a slot/);
		expect(() => found((r) => r.expressions.some((e: any) => e.elements.is('nothing')))).toThrow(/declares the modifier nothing/);
	});

	it('is only about the items that have the slots its tests read, under `not` too', () => {
		const some = (condition: Parameters<Parameters<Parameters<ReturnType<typeof functions>['where']>[0]>[0]['parameters']['some']>[0]) => namesOf(functions().where((f) => f.parameters.some(condition)));
		expect(some((p) => p.name.eq('x').not())).toEqual(['typed', 'other']);
		expect(some((p) => p.name.eq('y').not())).toEqual(['typed']);
		expect(some((p) => p.name.eq('y').or(p.pattern.eq('y')).not())).toEqual(['typed', 'rest']);
		expect(some((p) => p.name.eq('y').and(p.type.eq('int')).not())).toEqual(['typed', 'other']);
		expect(some((p) => p.default.count().eq(0))).toEqual([]);
	});

	it('takes a value from outside anew for each view', () => {
		const having = (name: string) => namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq(name))));
		expect([having('x'), having('y')]).toEqual([['typed'], ['typed', 'other']]);
	});

	it('refuses to ask one item for slots that no one kind has together', () => {
		expect(() => namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('x').and(p.pattern.eq('x')))))).toThrow(/no kind .*parameters holds has all the slots and modifiers/);
		expect(() => namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('x').and(p.pattern.eq('x')).not())))).toThrow(/no kind .*parameters holds/);
		expect(namesOf(functions().where((f) => f.parameters.some((p) => p.name.eq('x').and(p.pattern.eq('x')).or(p.name.eq('y')))))).toEqual(['typed', 'other']);
	});

	it('refuses a slot no kind of item has, and a callback that records nothing', () => {
		const unknownSlot = (f: any) => f.parameters.some((p: any) => p.callee.eq('x'));
		const plainValue = (f: any) => f.parameters.some(() => true);
		expect(() => functions().where(unknownSlot)).not.toThrow(/undefined/);
		expect(() => namesOf(functions().where(unknownSlot))).toThrow(/callee is not a slot of any kind .*parameters holds/);
		expect(() => namesOf(functions().where(plainValue))).toThrow(/recorded condition/);
	});
});
