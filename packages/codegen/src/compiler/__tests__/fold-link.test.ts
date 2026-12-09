import { describe, expect, it } from 'vitest';
import { assemblePredicted, assembleUnsurfaced, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { slotModelOf } from '../../bindings/input.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { EmitHaltedError } from '../../types/diagnostics.ts';
import type { RenderRule } from '../../types/rule.ts';
import { STRING as STRING_TYPE } from '../../types/rule-types.ts';
import { preference } from '../../dsl/primitives/preference.ts';
import { joinArmOf, NO_JOINS, ruleJoinArm } from '../model/join-seams/index.ts';
import { collectSitePreferences, registerOptions } from '../model/site-preferences.ts';
import { AbstractAssembledCompound, isNodeRef, storageKindOfRef, storageNodeOf, type AssembledNode } from '../model/node-map.ts';
import type { RawGrammar } from '../types.ts';

const SYM = (name: string) => ({ type: 'SYMBOL', name });
const STRING = (value: string) => ({ type: 'STRING', value });
const PATTERN = (value: string) => ({ type: 'PATTERN', value });
const SEQ = (...members: unknown[]) => ({ type: 'SEQ', members });
const CHOICE = (...members: unknown[]) => ({ type: 'CHOICE', members });
const FIELD = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const ALIAS = (content: unknown, value: string, named = true) => ({ type: 'ALIAS', content, named, value });

const qualified = (separator: string, name: string, qualifier: unknown = FIELD('qualifier', SYM('word'))) => SEQ(qualifier, STRING(separator), FIELD('name', SYM(name)));

const grammarOf = (rules: Record<string, unknown>, merged: boolean): RawGrammar => ({
	...predictedRawGrammarOf({ program: SEQ(ALIAS(SYM('scoped'), 'path'), ALIAS(SYM('scoped_type'), 'path')), ...rules, word: PATTERN('[a-z]+'), type_word: PATTERN('[A-Z][a-z]*') }),
	...(merged ? { bindingEffects: [{ kind: 'merge', name: 'path', kinds: ['scoped', 'scoped_type'] }] } : {})
} as RawGrammar);

const blockingCodes = (raw: RawGrammar): readonly string[] => {
	try {
		assembleUnsurfaced(raw);
		return [];
	} catch (error) {
		if (!(error instanceof EmitHaltedError)) throw error;
		return error.blocking.map((diagnostic) => diagnostic.code);
	}
};

const valueKinds = (node: AssembledNode, slot: string): readonly string[] =>
	storageNodeOf(node)
		.slots.find((each) => each.name === slot)!
		.values.flatMap((value) => (isNodeRef(value) && value.node !== undefined ? [storageKindOfRef(value.node)] : []))
		.sort();

describe('a merge folds its kinds into one display node', () => {
	const rules = { scoped: qualified('::', 'word'), scoped_type: qualified('::', 'type_word') };

	it('stamps each kind into the fold, not user-facing, and gives the display every value its kinds hold', () => {
		const { nodeMap } = assembleUnsurfaced(grammarOf(rules, true));
		const display = nodeMap.nodes.get('path')!;
		expect(display.foldedKinds?.map((kind) => kind.kind)).toEqual(['scoped', 'scoped_type']);
		for (const kind of ['scoped', 'scoped_type']) {
			const node = nodeMap.nodes.get(kind)!;
			expect(node.foldedInto).toBe(display);
			expect(node.userFacing).toBe(false);
			expect(nodeMap.nodeByKindId.get(node.kindId!)).toBe(display);
		}
		expect(valueKinds(display, 'name')).toEqual(['type_word', 'word']);
		expect(valueKinds(nodeMap.nodes.get('scoped')!, 'name')).toEqual(['word']);
	});

	it('refuses kinds whose slots differ in requiredness, naming the first difference', () => {
		expect(blockingCodes(grammarOf({ ...rules, scoped_type: qualified('::', 'type_word', CHOICE(FIELD('qualifier', SYM('word')), { type: 'BLANK' })) }, true))).toEqual(['merge-shape-differs']);
	});

	it('refuses kinds whose templates differ, though their slots agree', () => {
		expect(blockingCodes(grammarOf({ ...rules, scoped_type: qualified('.', 'type_word') }, true))).toEqual(['merge-shape-differs']);
	});

	it('takes the join stamps of every kind together in the fold template, and keeps each kind its own slots', () => {
		const { nodeMap } = assembleUnsurfaced(grammarOf(rules, true));
		const [scoped, scopedType, display] = ['scoped', 'scoped_type', 'path'].map((kind) => storageNodeOf(nodeMap.nodes.get(kind)!) as AbstractAssembledCompound);
		const separator = (node: AbstractAssembledCompound) => tokenRule(node.renderRule, '::')!;
		const name = (node: AbstractAssembledCompound) => node.slots.find((slot) => slot.name === 'name')!;
		const tokenJoins = { ...NO_JOINS, joinsNext: new Set([separator(scoped!).id!]), joinsPrevious: new Set([separator(scopedType!).id!]) };
		expect(ruleJoinArm(tokenJoins, separator(display!))).toEqual({ previous: true, next: true });
		const slotJoins = { ...NO_JOINS, joinsPrevious: new Set(name(scopedType!).sourceRuleIds) };
		expect(joinArmOf(slotJoins, name(display!).sourceRuleIds)).toEqual({ previous: true, next: false });
		for (const kind of [scoped!, scopedType!]) for (const id of name(kind).sourceRuleIds) expect(nodeMap.slotByRuleId.get(kind.kind)?.get(id)).toBe(name(kind));
	});
});

const walker = new RuleWalker<RenderRule>();
const tokenRule = (rule: RenderRule, text: string): RenderRule | undefined =>
	rule.type === STRING_TYPE && rule.value === text ? rule : walker.childrenOf(rule).map((child) => tokenRule(child, text)).find((found) => found !== undefined);

describe("a kind's template layout", () => {
	it('is written into the node model as the class holds it, and the bindings derivation reads it from there', () => {
		const { nodeMap, generatedIdTables } = assemblePredicted(grammarOf({ scoped: qualified('::', 'word'), scoped_type: qualified('::', 'type_word') }, true));
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: {}, supertypes: [] });
		for (const kind of ['scoped', 'scoped_type', 'path']) {
			const node = storageNodeOf(nodeMap.nodes.get(kind)!) as AbstractAssembledCompound;
			expect(node.templateLayout).toEqual({ SEQ: [{ slot: 'qualifier', multiplicity: 'one' }, { STRING: '::' }, { slot: 'name', multiplicity: 'one' }] });
			expect(model.get(kind)!.templateLayout).toEqual(node.templateLayout);
		}
	});
});

describe('a fold holds the options, not its kinds', () => {
	const spelled = (name: string) => SEQ(FIELD('qualifier', SYM('word')), FIELD('sep', CHOICE(STRING('::'), STRING(':::'))), FIELD('name', SYM(name)));
	const rules = { scoped: spelled('word'), scoped_type: spelled('type_word') };
	const declare = (kind: string) => ({ nodeMap: assembleUnsurfaced(grammarOf(rules, true)).nodeMap, kindEntries: [], options: { [kind]: { 'sep:': preference(':::') } } as never });

	it('registers an option addressed to the fold on the display', () => {
		const config = declare('path');
		registerOptions(config);
		collectSitePreferences(config);
		expect(storageNodeOf(config.nodeMap.nodes.get('path')!).slots.find((slot) => slot.name === 'sep')!.optionDefaultArm).toBe(':::');
	});

	it('refuses an option addressed to a kind under the fold', () => {
		expect(() => collectSitePreferences(declare('scoped'))).toThrow("option-address-invalid: options: 'scoped/sep:' names no site");
	});
});

describe('a display over several kinds that no merge declares', () => {
	it('is refused with alias-envelope-storage-count', () => {
		expect(blockingCodes(grammarOf({ scoped: qualified('::', 'word'), scoped_type: qualified('::', 'type_word') }, false))).toEqual(['alias-envelope-storage-count']);
	});

	it('passes when the kinds it shows are terminals', () => {
		const raw = predictedRawGrammarOf({ program: SEQ(ALIAS(STRING('a'), 'letter'), ALIAS(STRING('b'), 'letter')) }) as RawGrammar;
		expect(blockingCodes(raw)).toEqual([]);
	});
});
