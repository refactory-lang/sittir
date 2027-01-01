import { describe, expect, it } from 'vitest';
import type { AnyRule, ChoiceRule } from '@semmetree/model/rule';
import { dslArmStage, isTopologyMixed, partitionChoiceArms, simplifyArmStage } from '../choice-arm-partition.ts';

const sym = (name: string): AnyRule => ({ type: 'SYMBOL', name }) as AnyRule;
const str = (value: string): AnyRule => ({ type: 'STRING', value }) as AnyRule;
const field = (name: string, content: AnyRule): AnyRule => ({ type: 'FIELD', name, content }) as AnyRule;
const choice = (...members: AnyRule[]): ChoiceRule<'simplify'> =>
	({ type: 'CHOICE', members }) as unknown as ChoiceRule<'simplify'>;

describe('partitionChoiceArms', () => {
	it('classifies a FIELD wrapper arm as degenerate named at the DSL stage', () => {
		const p = partitionChoiceArms(choice(field('name', sym('_property_name')), sym('enum_assignment')), dslArmStage);
		expect(p.degenerateNamedArms).toHaveLength(1);
		expect(p.unionArms).toHaveLength(1);
		expect(isTopologyMixed(p)).toBe(true);
	});

	it('classifies a field over one fixed token as degenerate named at the DSL stage, so a choice of labelled slots has no structure', () => {
		const p = partitionChoiceArms(choice(field('arguments', sym('print_chevron_arguments')), field('trailing_comma', str(','))), dslArmStage);
		expect(p.degenerateNamedArms).toHaveLength(2);
		expect(p.structuredNamedArms).toHaveLength(0);
	});

	it('looks through precedence wrappers at the DSL stage', () => {
		const prec = { type: 'PREC', value: 1, content: field('quantifier', sym('quantifier')) } as AnyRule;
		const p = partitionChoiceArms(choice(prec, sym('capture')), dslArmStage);
		expect(p.degenerateNamedArms).toHaveLength(1);
		expect(p.unionArms).toHaveLength(1);
	});

	it('classifies a fieldName-stamped arm as degenerate named at the simplify stage', () => {
		const stamped = { ...sym('quantifier'), fieldName: 'quantifier' } as AnyRule;
		const p = partitionChoiceArms(choice(stamped, sym('capture')), simplifyArmStage);
		expect(p.degenerateNamedArms).toHaveLength(1);
		expect(p.unionArms).toHaveLength(1);
		expect(isTopologyMixed(p)).toBe(true);
	});

	it('routes a reference to a visible fixed-text kind as a union arm at the simplify stage', () => {
		const designation = { ...sym('parenthesized_variable_designation'), nonterminal: true } as AnyRule;
		const discard = { ...sym('discard'), nonterminal: false, literal: '_', kindId: 7 } as AnyRule;
		const p = partitionChoiceArms(choice(designation, discard), simplifyArmStage);
		expect(p.unionArms).toEqual([designation, discard]);
		expect(p.literalArms).toEqual([]);
	});

	it('keeps a hidden fixed-text kind, a fixed-text kind with no kind id, and a string as literal arms at the simplify stage', () => {
		const designation = { ...sym('parenthesized_variable_designation'), nonterminal: true } as AnyRule;
		const hidden = { ...sym('_dot'), nonterminal: false, literal: '.', kindId: 8, hidden: true } as AnyRule;
		const unstamped = { ...sym('discard'), nonterminal: false, literal: '_' } as AnyRule;
		const text = { ...str(';'), nonterminal: false } as AnyRule;
		const p = partitionChoiceArms(choice(designation, hidden, unstamped, text), simplifyArmStage);
		expect(p.unionArms).toEqual([designation]);
		expect(p.literalArms).toEqual([hidden, unstamped, text]);
	});

	it('reads a tree-sitter optional, CHOICE(x, BLANK), the same as OPTIONAL(x) at the DSL stage', () => {
		const blank = { type: 'BLANK' } as unknown as AnyRule;
		const tsOptional = choice({ type: 'CHOICE', members: [field('name', sym('n')), blank] } as AnyRule, {
			type: 'CHOICE',
			members: [{ type: 'REPEAT', content: { type: 'CHOICE', members: [sym('a'), blank] } } as AnyRule, blank]
		} as AnyRule);
		const semmetreeOptional = choice({ type: 'OPTIONAL', content: field('name', sym('n')) } as AnyRule, {
			type: 'OPTIONAL',
			content: { type: 'REPEAT', content: { type: 'OPTIONAL', content: sym('a') } }
		} as AnyRule);
		const shape = (p: ReturnType<typeof partitionChoiceArms>) => Object.values(p).map((arms) => arms.length);
		expect(shape(partitionChoiceArms(tsOptional, dslArmStage))).toEqual(shape(partitionChoiceArms(semmetreeOptional, dslArmStage)));
		expect(shape(partitionChoiceArms(tsOptional, dslArmStage))).toEqual([1, 0, 1, 0, 0]);
	});

	it('is not topology-mixed for a union of kinds, nor for fields with different names', () => {
		expect(isTopologyMixed(partitionChoiceArms(choice(sym('a'), sym('b'), str('x')), dslArmStage))).toBe(false);
		const fields = choice(field('a', sym('a')), field('b', sym('b')));
		expect(isTopologyMixed(partitionChoiceArms(fields, dslArmStage))).toBe(false);
	});

	it('is topology-mixed for a union arm beside a structured arm', () => {
		const seq = { type: 'SEQ', members: [str('('), sym('b'), str(')')] } as AnyRule;
		expect(isTopologyMixed(partitionChoiceArms(choice(sym('a'), seq), dslArmStage))).toBe(true);
	});
});
