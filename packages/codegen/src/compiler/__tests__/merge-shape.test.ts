import { describe, expect, it } from 'vitest';
import type { RenderRule } from '@sittir/model/rule';
import { foldDifference, layoutOf, leadsDiffer, mergeDifference, slotKindsInLayout, type MergeShape } from '../merge-shape.ts';

const slot = (name: string, required = true, multiple = false, minimum?: 2) => ({ name, required, multiple, ...(minimum === undefined ? {} : { minimum }) });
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

	describe('a list one kind leads with its separator and the other does not', () => {
		const list = (modes: Readonly<Record<string, string>> = {}) => ({ slot: 'items', multiplicity: 'nonEmptyArray', separator: { STRING: '|' }, ...modes });
		const items = [slot('items', true, true)];
		const twoItems = [slot('items', true, true, 2)];
		const bare = shape('list', twoItems, { template: list(), slotKinds: [['type']] });
		const LEADS = "'list' and 'prefix' lead a list with its separator differently";

		it('agrees when both lists hold the same kinds, since a fold writes the separator for one item', () => {
			const prefix = shape('prefix', items, { template: list({ leading: 'mandatory' }), slotKinds: [['type']] });
			expect(mergeDifference(bare, prefix)).toBeUndefined();
			expect(leadsDiffer(bare, prefix)).toBe(true);
			expect(leadsDiffer(bare, bare)).toBe(false);
		});

		it('differs when the list without the separator takes one item, or the list led by it needs two, since a fold tells the two apart by one item', () => {
			const prefix = (slots: ReturnType<typeof slot>[]) => shape('prefix', slots, { template: list({ leading: 'mandatory' }), slotKinds: [['type']] });
			expect(mergeDifference(shape('list', items, { template: list(), slotKinds: [['type']] }), prefix(items))).toContain(LEADS);
			expect(mergeDifference(bare, prefix(twoItems))).toContain(LEADS);
			expect(mergeDifference(prefix(twoItems), bare)).toContain('lead a list with its separator differently');
			expect(mergeDifference(prefix(items), bare)).toBeUndefined();
		});

		it('differs when the lists hold other kinds, or the lead is optional, or one list also ends with the separator', () => {
			expect(mergeDifference(bare, shape('prefix', items, { template: list({ leading: 'mandatory' }), slotKinds: [['digit']] }))).toContain(LEADS);
			expect(mergeDifference(bare, shape('prefix', items, { template: list({ leading: 'optional' }), slotKinds: [['type']] }))).toContain(LEADS);
			expect(mergeDifference(bare, shape('prefix', items, { template: list({ leading: 'mandatory', trailing: 'mandatory' }), slotKinds: [['type']] }))).toBe("'list' and 'prefix' have different templates");
		});

		it('compares the kinds as names, so two literals are not one literal that spells both', () => {
			const two = shape('list', items, { template: list(), slotKinds: [['"a"', '"b"']] });
			expect(mergeDifference(two, shape('prefix', items, { template: list({ leading: 'mandatory' }), slotKinds: [['"a t:b"']] }))).toContain(LEADS);
		});

		it('differs in a group when two of its kinds differ, though each agrees with the first', () => {
			const prefix = shape('prefix', items, { template: list({ leading: 'mandatory' }), slotKinds: [['type']] });
			const digits = shape('digits', twoItems, { template: list(), slotKinds: [['digit']] });
			expect([mergeDifference(bare, prefix), mergeDifference(bare, digits)]).toEqual([undefined, undefined]);
			expect(foldDifference([bare, prefix, digits])).toContain("'prefix' and 'digits' lead a list with its separator differently");
			expect(foldDifference([bare, prefix])).toBeUndefined();
		});

		it('differs when two lists each lead with their separators differently, since a fold writes a separator by item count for one list alone', () => {
			const pair = (modes: Readonly<Record<string, string>>) => ({ SEQ: [list(modes), { STRING: ';' }, { ...list(modes), slot: 'rest' }] });
			const both = [slot('items', true, true), slot('rest', true, true)];
			const twice = mergeDifference(shape('list', both, { template: pair({}), slotKinds: [['type'], ['type']] }), shape('prefix', both, { template: pair({ leading: 'mandatory' }), slotKinds: [['type'], ['type']] }));
			expect(twice).toBe("'list' and 'prefix' lead 2 lists with their separators differently, and a fold writes a separator by its item count for one list alone");
		});

		it('differs when the list is a slot the template names more than once, whose own kinds no slot holds apart', () => {
			const arms = (modes: Readonly<Record<string, string>>) => ({ CHOICE: [{ SEQ: [{ STRING: 'a' }, list(modes)] }, { SEQ: [{ STRING: 'b' }, list()] }] });
			expect(slotKindsInLayout(arms({}), () => ['digit', 'word'])).toEqual([undefined, undefined]);
			expect(slotKindsInLayout(list(), () => ['word', 'digit', 'word'])).toEqual([['digit', 'word']]);
			const twice = (name: string, modes: Readonly<Record<string, string>>) => shape(name, items, { template: arms(modes), slotKinds: slotKindsInLayout(arms(modes), () => ['digit', 'word']) });
			expect(mergeDifference(twice('list', {}), twice('prefix', { leading: 'mandatory' }))).toContain(LEADS);
		});
	});
});

describe('layoutOf', () => {
	const separated = (name: string, fieldName?: string) =>
		({ type: 'SYMBOL', name, multiplicity: 'array', separator: { value: { type: 'STRING', value: ';' } }, ...(fieldName === undefined ? {} : { fieldName }) }) as unknown as RenderRule;

	it("keeps a separated element's kind and multiplicity beside its separator, so lists of different elements differ", () => {
		expect(layoutOf(separated('var_spec'))).toEqual({ SYMBOL: 'var_spec', multiplicity: 'array', separator: { STRING: ';' } });
		expect(layoutOf(separated('var_spec'))).not.toEqual(layoutOf(separated('const_spec')));
	});

	it('lays out a separated field by its slot name and multiplicity, with its separator', () => {
		expect(layoutOf(separated('var_spec', 'specs'))).toEqual({ slot: 'specs', multiplicity: 'array', separator: { STRING: ';' } });
	});

	it('writes whether the separator leads or ends the list beside it, so every fold check sees it', () => {
		const delimited = { type: 'SYMBOL', name: 'type', fieldName: 'types', multiplicity: 'nonEmptyArray', separator: { value: { type: 'STRING', value: '|' }, leading: 'mandatory', trailing: 'optional' } } as unknown as RenderRule;
		expect(layoutOf(delimited)).toEqual({ slot: 'types', multiplicity: 'nonEmptyArray', separator: { STRING: '|' }, leading: 'mandatory', trailing: 'optional' });
	});
});
