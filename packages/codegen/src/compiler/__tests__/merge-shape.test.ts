import { describe, expect, it } from 'vitest';
import type { RenderRule } from '@sittir/model/rule';
import { layoutOf, mergeDifference, type MergeShape } from '../merge-shape.ts';

const slot = (name: string, required = true, multiple = false) => ({ name, required, multiple });
const shape = (kind: string, slots: ReturnType<typeof slot>[], extra: Partial<MergeShape> = {}): MergeShape => ({ kind, slots, ...extra });

describe('mergeDifference', () => {
	it('agrees for kinds whose slots agree, whatever order they are listed in', () => {
		expect(mergeDifference(shape('a', [slot('qualifier'), slot('name')]), shape('b', [slot('name'), slot('qualifier')]))).toBeUndefined();
	});

	it('names the kind and slot where requiredness differs', () => {
		expect(mergeDifference(shape('dotted_name', [slot('qualifier', false), slot('name')]), shape('member_type', [slot('qualifier'), slot('name')]))).toBe(
			"'dotted_name' has slot 'qualifier' (optional, one) where 'member_type' has slot 'qualifier' (required, one)"
		);
	});

	it('names the kinds where one holds one value and the other several', () => {
		expect(mergeDifference(shape('block', [slot('statements', false, true)]), shape('suite_inline', [slot('statements')]))).toContain('(optional, several)');
	});

	it('names a slot one kind lacks, and compares slots with the name erased by shape alone', () => {
		expect(mergeDifference(shape('a', [slot('x')]), shape('b', [slot('x'), slot('y')]))).toBe("'a' has no more slots where 'b' has slot 'y' (required, one)");
		expect(mergeDifference(shape('a', [slot('')]), shape('b', [slot('')]))).toBeUndefined();
	});

	it('then compares templates', () => {
		expect(mergeDifference(shape('a', [], { template: ['x'] }), shape('b', [], { template: ['y'] }))).toBe("'a' and 'b' have different templates");
		expect(mergeDifference(shape('a', [], { template: ['x'] }), shape('b', [], { template: ['x'] }))).toBeUndefined();
	});
});

describe('layoutOf', () => {
	const separated = (name: string, fieldName?: string) =>
		({ type: 'SYMBOL', name, multiplicity: 'array', separator: { value: { type: 'STRING', value: ';' } }, ...(fieldName === undefined ? {} : { fieldName }) }) as unknown as RenderRule;

	it("keeps a separated element's kind and multiplicity beside its separator, so lists of different elements differ", () => {
		expect(layoutOf(separated('var_spec'))).toEqual({ SYMBOL: 'var_spec', multiplicity: 'array', separator: { STRING: ';' } });
		expect(layoutOf(separated('var_spec'))).not.toEqual(layoutOf(separated('const_spec')));
	});

	it('lays out a choice whose arms each write one slot alone as that slot, holding what any arm holds', () => {
		const arm = (fieldName: string, multiplicity?: string, value = ';') => ({ type: 'SYMBOL', name: 'x', fieldName, ...(multiplicity === undefined ? {} : { multiplicity, separator: { value: { type: 'STRING', value } } }) });
		const choice = (...members: unknown[]) => layoutOf({ type: 'CHOICE', members } as unknown as RenderRule);
		const list = { slot: 'items', multiplicity: 'nonEmptyArray', separator: { STRING: ';' } };
		expect(choice(arm('items', 'nonEmptyArray'), arm('items'))).toEqual(list);
		expect(choice(arm('items'), arm('items', 'array'))).toEqual({ ...list, multiplicity: 'array' });
		expect(choice(arm('items'), arm('items'))).toEqual({ slot: 'items', multiplicity: 'one' });
		expect(choice(arm('items', 'nonEmptyArray'), arm('items', 'nonEmptyArray', ','))).toEqual({ CHOICE: [list, { ...list, separator: { STRING: ',' } }] });
		expect(choice(arm('items', 'nonEmptyArray'), arm('others'))).toEqual({ CHOICE: [list, { slot: 'others', multiplicity: 'one' }] });
	});

	it('says how a separator stands at the edges of a list, since that changes what a lone item is written with', () => {
		const flanked = (flank: object) => layoutOf({ type: 'SYMBOL', name: 'x', fieldName: 'items', multiplicity: 'array', separator: { value: { type: 'STRING', value: ',' }, ...flank } } as unknown as RenderRule);
		expect(flanked({ trailing: 'optional', terminated: true })).toEqual({ slot: 'items', multiplicity: 'array', separator: { STRING: ',' }, trailing: 'optional', terminated: true });
		expect(flanked({ leading: 'mandatory' })).not.toEqual(flanked({}));
	});

	it('lays out a separated field by its slot name and multiplicity, with its separator', () => {
		expect(layoutOf(separated('var_spec', 'specs'))).toEqual({ slot: 'specs', multiplicity: 'array', separator: { STRING: ';' } });
	});
});
