import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { assemblePredicted, assembleUnsurfaced, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { slotModelOf } from '../../bindings/input.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import { bareAcceptClosure } from '../model/from.ts';
import { classifyFactoryEmission } from '../model/shared.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { EmitHaltedError } from '../../types/diagnostics.ts';
import type { RenderRule } from '@sittir/model/rule';
import { STRING as STRING_TYPE } from '@sittir/model/rule-types';
import { preference } from '../../dsl/primitives/preference.ts';
import { hydrateSlotRefs } from '../assemble.ts';
import { joinArmOf, ruleJoinArm } from '../model/join-seams/index.ts';
import { NO_JOINS } from '@sittir/model/join-seams';
import { collectSitePreferences, registerOptions } from '../model/site-preferences.ts';
import { AbstractAssembledCompound, type AssembledSupertype, foldedKindOf, isNodeRef, slotMinimum, storageKindOfRef, storageNodeOf, type AssembledNode, type NodeOrTerminal } from '../model/node-map.ts';
import { builtTypeSurfaceOf, compoundStructureRow } from '../../emitters/factories.ts';
import { foldMemberType, foldNarrowingsOf, emitTypesModules, printTypesInput } from '../../emitters/types.ts';
import { functionType, objectType, qualifiedIdentifier, typeIdentifier } from '../../emitters/type-expression.ts';
import { collectKindEntries } from '../model/kind-discriminant.ts';
import type { NodeMap, RawGrammar } from '../types.ts';

const SYM = (name: string) => ({ type: 'SYMBOL', name });
const STRING = (value: string) => ({ type: 'STRING', value });
const PATTERN = (value: string) => ({ type: 'PATTERN', value });
const SEQ = (...members: unknown[]) => ({ type: 'SEQ', members });
const CHOICE = (...members: unknown[]) => ({ type: 'CHOICE', members });
const FIELD = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const ALIAS = (content: unknown, value: string, named = true) => ({ type: 'ALIAS', content, named, value });
const REPEAT = (content: unknown) => ({ type: 'REPEAT', content });
const BLANK = { type: 'BLANK' };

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

	it('refuses a kind that is no compound, since it has no template to compare', () => {
		const raw = {
			...predictedRawGrammarOf({ program: SEQ(ALIAS(SYM('letter'), 'joined'), ALIAS(SYM('digits'), 'joined')), letter: STRING('a'), digits: PATTERN('[0-9]+') }),
			bindingEffects: [{ kind: 'merge', name: 'joined', kinds: ['letter', 'digits'] }]
		} as RawGrammar;
		expect(blockingCodes(raw)).toEqual(['merge-shape-differs']);
	});

	const outerFolds = (outerA: unknown, outerB: unknown, rules: Record<string, unknown> = {}): RawGrammar =>
		({
			...predictedRawGrammarOf({
				program: SEQ(ALIAS(SYM('outer_a'), 'outer'), ALIAS(SYM('outer_b'), 'outer'), ALIAS(SYM('inner_b'), 'inner')),
				outer_a: outerA,
				outer_b: outerB,
				inner_a: SEQ(FIELD('value', SYM('word')), STRING('!')),
				inner_b: SEQ(FIELD('value', SYM('digits')), STRING('!')),
				word: PATTERN('[a-z]+'),
				digits: PATTERN('[0-9]+'),
				...rules
			}),
			bindingEffects: [
				{ kind: 'merge', name: 'inner', kinds: ['inner_a', 'inner_b'] },
				{ kind: 'merge', name: 'outer', kinds: ['outer_a', 'outer_b'] }
			]
		}) as RawGrammar;
	const nestedFolds = (outerA: unknown, outerB: unknown, rules: Record<string, unknown> = {}): RawGrammar =>
		outerFolds(SEQ(STRING('('), FIELD('inner', outerA), STRING(')')), SEQ(STRING('('), FIELD('inner', outerB), STRING(')')), rules);
	const innerOf = (kind: string) => ALIAS(SYM(kind), 'inner');
	const listOf = (item: unknown) => SEQ(FIELD('item', item), REPEAT(SEQ(STRING(','), FIELD('item', item))), CHOICE(STRING(','), BLANK));

	it('refuses lists whose elements hold different kinds of another fold, as it refuses kinds whose slots do', () => {
		const raw = outerFolds(listOf(innerOf('inner_a')), listOf(innerOf('inner_b')));
		expect(storageNodeOf(assembleUnsurfaced(outerFolds(listOf(innerOf('inner_a')), listOf(innerOf('inner_a')))).nodeMap.nodes.get('outer_a')!).modelType).toBe('list');
		expect(() => assembleUnsurfaced(raw)).toThrow(/merge-shape-differs: merge 'outer': outer_a holds inner_a of inner in \S+ and outer_b holds inner_b, which the run-time check cannot tell apart/);
	});

	it('takes lists whose elements hold the same kind of another fold', () => {
		const { nodeMap } = assembleUnsurfaced(outerFolds(listOf(innerOf('inner_a')), listOf(innerOf('inner_a'))));
		expect(nodeMap.nodes.get('outer')!.foldedKinds?.map((kind) => kind.kind)).toEqual(['outer_a', 'outer_b']);
	});

	describe('over lists that differ in how many items they need', () => {
		const REPEAT1 = (content: unknown) => ({ type: 'REPEAT1', content });
		const barred = (item: string) => SEQ(STRING('|'), FIELD('item', SYM(item)));
		const twoOrMore = (item: string) => SEQ(FIELD('item', SYM(item)), REPEAT1(barred(item)));
		const oneOrMore = (item: string) => SEQ(STRING('|'), FIELD('item', SYM(item)), REPEAT(barred(item)));
		const barsOf = (first: unknown, other: unknown) => {
			const raw = {
				...predictedRawGrammarOf({
					program: SEQ(ALIAS(SYM('first'), 'bars'), ALIAS(SYM('other'), 'bars')),
					first,
					other,
					word: PATTERN('[a-z]+'),
					digits: PATTERN('[0-9]+')
				}),
				bindingEffects: [{ kind: 'merge', name: 'bars', kinds: ['first', 'other'] }]
			} as RawGrammar;
			return assembleUnsurfaced(raw);
		};
		const minimumOf = (first: unknown, other: unknown): number =>
			slotMinimum(storageNodeOf(barsOf(first, other).nodeMap.nodes.get('bars')!).slots.find((slot) => slot.name === 'item')!);
		const narrowed = (first: unknown, other: unknown): readonly string[] => {
			const { nodeMap, generatedIdTables } = barsOf(first, other);
			return [...foldNarrowingsOf(nodeMap, collectKindEntries(nodeMap, generatedIdTables)).keys()].map(({ kind }) => kind);
		};

		it('needs one item when a kind under it takes one, whichever kind comes first', () => {
			expect(minimumOf(twoOrMore('word'), oneOrMore('word'))).toBe(1);
			expect(minimumOf(oneOrMore('word'), twoOrMore('word'))).toBe(1);
		});

		it('needs two items when every kind under it does', () => {
			expect(minimumOf(twoOrMore('word'), twoOrMore('digits'))).toBe(2);
		});

		it('narrows no kind under it by how many items the kind needs, since a node of the fold takes its form from its items', () => {
			expect(narrowed(twoOrMore('word'), oneOrMore('word'))).toEqual([]);
			expect(narrowed(twoOrMore('word'), twoOrMore('digits'))).toEqual(['first', 'other']);
		});
	});

	describe('under a supertype that shows both of its kinds', () => {
		const BOTH = CHOICE(ALIAS(SYM('first'), 'path'), ALIAS(SYM('other'), 'path'));
		const shown = (first: unknown, other: unknown, either: unknown = BOTH, nested: Record<string, unknown> = {}) => () =>
			assembleUnsurfaced({
				...predictedRawGrammarOf({ program: SEQ(STRING('h'), SYM('either')), either, ...nested, first, other, word: PATTERN('[a-z]+'), type_word: PATTERN('[A-Z][a-z]*') }, ['either']),
				bindingEffects: [{ kind: 'merge', name: 'path', kinds: ['first', 'other'] }]
			} as RawGrammar);
		const barred = SEQ(STRING('|'), FIELD('item', SYM('word')));

		it.each([
			['directly', BOTH, {}],
			['through a hidden choice', CHOICE(SYM('_nested'), SYM('word')), { _nested: BOTH }]
		])('is refused when a slot of theirs admits different kinds, since the supertype holds the first alone: shown %s', (_label, either, nested) => {
			expect(shown(qualified('::', 'word'), qualified('::', 'type_word'), either, nested)).toThrow(
				"supertype-fold-kind-dropped: supertype 'either' shows 'first' and 'other' as 'path' and holds only 'first', but slot 'name' (required, one) admits word in 'first' and slot 'name' (required, one) admits type_word in 'other'"
			);
		});

		it('is taken when every slot of theirs admits the same kinds, however many items each kind needs', () => {
			expect(shown(SEQ(FIELD('item', SYM('word')), { type: 'REPEAT1', content: barred }), SEQ(STRING('|'), FIELD('item', SYM('word')), REPEAT(barred)))).not.toThrow();
		});
	});

	it('refuses kinds that hold different kinds of another fold in one slot, since the run-time check places a node of that fold by its kind id alone', () => {
		expect(() => assembleUnsurfaced(nestedFolds(innerOf('inner_a'), innerOf('inner_b')))).toThrow(
			"merge-shape-differs: merge 'outer': outer_a holds inner_a of inner in inner and outer_b holds inner_b, which the run-time check cannot tell apart: it places a node of inner by its kind id alone"
		);
	});

	it('takes kinds where only some hold another fold in a slot, since a kind that holds none of it refuses its node by kind id', () => {
		const { nodeMap } = assembleUnsurfaced(nestedFolds(innerOf('inner_a'), SYM('other'), { other: SEQ(FIELD('value', SYM('word')), STRING('?')) }));
		hydrateSlotRefs(nodeMap);
		expect(nodeMap.nodes.get('outer')!.foldedKinds?.map((kind) => kind.kind)).toEqual(['outer_a', 'outer_b']);
		expect(heldBy(nodeMap, 'outer', 'inner')).toEqual([
			['inner', 'inner_a'],
			['other', undefined]
		]);
	});

	it('keeps slots of two arms from sitting beside each other on the display, whose slots the fold rebuilt', () => {
		const either = (right: string) => SEQ(CHOICE(FIELD('left', SYM('word')), FIELD('right', SYM(right))), STRING('!'));
		const { nodeMap } = assembleUnsurfaced(grammarOf({ scoped: either('word'), scoped_type: either('type_word') }, true));
		const display = storageNodeOf(nodeMap.nodes.get('path')!) as AbstractAssembledCompound;
		const [left, right] = ['left', 'right'].map((name) => display.slots.find((slot) => slot.name === name)!);
		expect(display.sittingBeside(left!)(right!)).toBe(false);
	});

	it('takes the join stamps of every kind together in the fold template, and keeps each kind its own slots', () => {
		const { nodeMap } = assembleUnsurfaced(grammarOf(rules, true));
		const [scoped, scopedType, display] = ['scoped', 'scoped_type', 'path'].map((kind) => storageNodeOf(nodeMap.nodes.get(kind)!) as AbstractAssembledCompound);
		const separator = (node: AbstractAssembledCompound) => tokenRule(nodeMap.normalizedRules[node.kind]!, '::')!;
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

const heldBy = (nodeMap: NodeMap, kind: string, slot: string): readonly (readonly [string, string | undefined])[] =>
	storageNodeOf(nodeMap.nodes.get(kind)!)
		.slots.find((each) => each.name === slot)!
		.values.flatMap((value) => (isNodeRef(value) ? [[storageKindOfRef(value.node), foldedKindOf(value)?.kind] as const] : []));

describe('a copy shown as its source', () => {
	const PAIR = "seq('(', field('left', choice($.word, $.other)), optional(field('right', $.word)), ')')";
	const assembledRowsWith = async (holder: string, pair = PAIR) => {
		const upstream = {
			extras: '/\\s/',
			rules: `source: ($) => repeat(choice($.holder, $.other)), holder: ($) => seq('h', $.pair), pair: ($) => ${pair}, num: () => /[0-9]+/, other: ($) => seq('o', $.pair, $.num)`
		};
		const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { holder: ($) => ${holder} }`));
		hydrateSlotRefs(nodeMap);
		return { nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
	};
	const assembledWith = async (holder: string, pair = PAIR): Promise<NodeMap> => (await assembledRowsWith(holder, pair)).nodeMap;
	const NESTED_PAIR = "seq('(', field('left', choice($.word, $.other, $.pair)), optional(field('right', $.word)), ')')";
	const nestedHolder = (inner: string) => `seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, $._inner)))), _inner: ($) => seq('!', replace(copy($.pair), 'left:', ${inner}))`;

	it('folds into its source when it narrows it: the copy is a kind under the source, and its holder holds the source by the copy', async () => {
		const nodeMap = await assembledWith("seq('h', field('pair', replace(copy($.pair), 'left:', $.word)))");
		const pair = nodeMap.nodes.get('pair')!;
		const copy = nodeMap.nodes.get('_pair_holder')!;
		expect(pair.foldedKinds?.map((kind) => kind.kind)).toEqual(['pair', '_pair_holder']);
		expect([copy.foldedInto, copy.userFacing, pair.foldedInto]).toEqual([pair, false, undefined]);
		expect(heldBy(nodeMap, 'holder', 'pair')).toEqual([['pair', '_pair_holder']]);
	});

	it.each([
		['admits a kind its source slot does not', "seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, $.num))))", /left admits num, which the source slot does not/],
		[
			'holds a slot its source does not',
			"seq('h', field('pair', replace(copy($.pair), '3', seq(')', field('extra', $.num)))))",
			/its shape is not the source shape: 'pair' has slot 'left' \(required, one\) where '_pair_holder' has slot 'extra' \(required, one\)/
		],
		['holds itself', "seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, replace(copy($.pair), 'left:', $.word)))))", /left admits _pair_holder, which the source slot does not/],
		['holds a copy that widens its own source', nestedHolder('choice($.word, $.num)'), /left admits _pair_inner, which the source slot does not/]
	])('is refused when it %s, so its author gives it a name of its own', async (_label, holder, reason) => {
		const refusal = assembledWith(holder, NESTED_PAIR);
		await expect(refusal).rejects.toThrow(/shown-copy-not-narrowing: _pair_holder is shown as pair but does not narrow it: /);
		await expect(refusal).rejects.toThrow(reason);
	});

	const LIST = "seq(field('item', $.word), repeat1(seq('|', field('item', $.word))))";
	const LEADING_LIST = "seq('|', field('item', $.word), repeat(seq('|', field('item', $.word))))";
	it.each([
		['also ends its list with the separator', "seq(field('item', $.word), repeat(seq('|', field('item', $.word))), '|')", LIST, /its shape is not the source shape: 'pair' and '_pair_holder' have different templates/],
		['leads its list with the separator where its source does not', LEADING_LIST, LIST, /it and its source differ in whether a list leads with its separator/],
		['does not lead its list with the separator where its source does', LIST, LEADING_LIST, /it and its source differ in whether a list leads with its separator/]
	])('is refused when it %s, since a copy is written by its source template', async (_label, list, source, reason) => {
		const refusal = assembledWith(`seq('h', field('pair', replace(copy($.pair), '.', ${list})))`, source);
		await expect(refusal).rejects.toThrow(/shown-copy-not-narrowing: _pair_holder is shown as pair but does not narrow it: /);
		await expect(refusal).rejects.toThrow(reason);
	});

	it('is refused when it holds the whole of a kind its source slot holds only a copy of', async () => {
		const upstream = {
			extras: '/\\s/',
			rules: `source: ($) => repeat(choice($.outer, $.user)), user: ($) => seq('u', $.outer), outer: ($) => seq('o', $.inner), inner: ($) => seq('(', field('item', choice($.word, $.num)), ')'), num: () => /[0-9]+/`
		};
		const rules = (held: string) => `rules: { outer: ($) => seq('o', field('inner', replace(copy($.inner), 'item:', $.word))), user: ($) => seq('u', field('outer', replace(copy($.outer), 'inner:', ${held}))) }`;
		const linked = (held: string) => evaluateTempGrammar(upstream, rules(held)).then((raw) => assemblePredicted(raw));
		await expect(linked('$.inner')).rejects.toThrow(/shown-copy-not-narrowing: _outer_user is shown as outer but does not narrow it: inner holds any inner, where the source slot holds only _inner_outer/);
	});

	it('is held beside its source by a supertype that shows both', async () => {
		const upstream = {
			extras: '/\\s/',
			supertypes: '$.either',
			rules: `source: ($) => repeat(seq('h', $.either)), either: ($) => choice($.pair, $.other), pair: ($) => ${PAIR}, other: ($) => seq('o', $.word)`
		};
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { either: ($) => choice($.pair, replace(copy($.pair), 'left:', $.word), $.other) }`));
		const { subtypes } = storageNodeOf(nodeMap.nodes.get('either')!) as AssembledSupertype;
		expect(subtypes.map((ref) => foldedKindOf(ref, nodeMap)?.kind)).toEqual(['pair', '_pair_either', undefined]);
	});

	it("folds when it holds a copy that narrows its own source, and its read checks the held copy against that copy's narrowing", async () => {
		const { nodeMap, kindEntries } = await assembledRowsWith(nestedHolder('$.word'), NESTED_PAIR);
		const pair = nodeMap.nodes.get('pair')!;
		expect(pair.foldedKinds?.map((kind) => kind.kind).sort()).toEqual(['_pair_holder', '_pair_inner', 'pair']);
		const [word, pairId] = [nodeMap.nodes.get('word')!.kindId!, pair.kindId!];
		const inner = 'a pair whose left is word';
		const holder = `a pair whose left is word / (${inner})`;
		expect(compoundStructureRow(pair as never, nodeMap, kindEntries)?.narrowings).toEqual(
			expect.arrayContaining([
				[inner, [['left', [word], true]]],
				[holder, [['left', [word, pairId].sort((a, b) => a - b), true, [[pairId, [inner]]]]]]
			])
		);
		expect(compoundStructureRow(nodeMap.nodes.get('holder') as never, nodeMap, kindEntries)?.folds).toEqual([[expect.any(String), 'holder.pair', pairId, [holder]]]);
	});

	it('is refused when it holds another kind of a fold than its source slot holds', async () => {
		const upstream = {
			extras: '/\\s/',
			rules: `holder: ($) => seq('h', $.pair), pair: ($) => seq('(', field('left', $.inner_a), ')'), inner_a: ($) => seq(field('value', $.word), '!'), inner_b: ($) => seq(field('value', $.num), '!'), num: () => /[0-9]+/, other: ($) => seq('o', $.pair, $.inner_b), source: ($) => repeat(choice($.holder, $.other))`
		};
		const config = `rules: { holder: ($) => seq('h', field('pair', replace(copy($.pair), 'left:', $.inner_b))) }`;
		const bindings = `edits: { inner_a: { '.': merge('inner', ['inner_a', 'inner_b']) } }`;
		const refusal = evaluateTempGrammar(upstream, config, { bindings }).then((raw) => assemblePredicted(raw));
		await expect(refusal).rejects.toThrow(/shown-copy-not-narrowing: _pair_holder is shown as pair but does not narrow it: left admits inner_b, which the source slot does not/);
	});


	it('reads a merge member whose slot holds members of two other folds as holding its own member of each', async () => {
		const bracketed = (open: string, item: string, close: string) => `seq('${open}', field('item', $.${item}), '${close}')`;
		const upstream = {
			extras: '/\\s/',
			supertypes: '$._left_item, $._right_item',
			rules: [
				"source: ($) => repeat(choice(seq('l', field('tree', $.left_tree)), seq('r', field('tree', alias($.right_tree, $.left_tree)))))",
				"left_tree: ($) => seq('(', field('nest', $._left_item), ')')",
				"right_tree: ($) => seq('(', field('nest', $._right_item), ')')",
				'_left_item: ($) => choice($.left_square, $.left_curly)',
				'_right_item: ($) => choice(alias($.right_square, $.left_square), alias($.right_curly, $.left_curly))',
				`left_square: ($) => ${bracketed('[', 'word', ']')}`,
				`right_square: ($) => ${bracketed('[', 'num', ']')}`,
				`left_curly: ($) => ${bracketed('{', 'word', '}')}`,
				`right_curly: ($) => ${bracketed('{', 'num', '}')}`,
				'num: () => /[0-9]+/'
			].join(', ')
		};
		const bindings = `edits: { left_square: { '.': merge('square', ['left_square', 'right_square']) }, left_curly: { '.': merge('curly', ['left_curly', 'right_curly']) }, left_tree: { '.': merge('tree', ['left_tree', 'right_tree']) } }`;
		const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, '', { bindings }));
		const row = compoundStructureRow(nodeMap.nodes.get('tree') as never, nodeMap, collectKindEntries(nodeMap, generatedIdTables));
		const [square, curly] = [nodeMap.nodes.get('square')!.kindId!, nodeMap.nodes.get('curly')!.kindId!];
		const heldIn = (tree: string) => row?.narrowings?.find(([name]) => name === tree)?.[1].find(([accessor]) => accessor === 'nest')?.[3];
		expect(heldIn('left_tree')).toEqual(expect.arrayContaining([[square, ['left_square']], [curly, ['left_curly']]]));
		expect(heldIn('right_tree')).toEqual(expect.arrayContaining([[square, ['right_square']], [curly, ['right_curly']]]));
	});

	it('folds when it requires a slot its source holds as optional, since requiring it narrows the source', async () => {
		const nodeMap = await assembledWith("seq('h', field('pair', replace(copy($.pair), '2', field('right', $.word))))");
		expect(nodeMap.nodes.get('_pair_holder')!.foldedInto).toBe(nodeMap.nodes.get('pair'));
		expect(heldBy(nodeMap, 'holder', 'pair')).toEqual([['pair', '_pair_holder']]);
	});

	describe('two copies of one source in one slot', () => {
		const foldOf = async (pair: string) => {
			const nodeMap = await assembledWith(
				"seq('h', field('pair', choice($._lefty, $._righty))), _lefty: ($) => replace(copy($.pair), 'left:', $.word), _righty: ($) => seq('!', replace(copy($.pair), 'right:', $.num))",
				pair
			);
			const copies = nodeMap.nodes.get('pair')!.foldedKinds!.map((kind) => kind.kind).filter((kind) => kind !== 'pair');
			return { copies, held: heldBy(nodeMap, 'holder', 'pair') };
		};

		it('folds each, and the slot holds the source by each copy', async () => {
			const { copies, held } = await foldOf("seq('(', field('left', choice($.word, $.other)), field('right', choice($.word, $.num)), ')')");
			expect(copies).toHaveLength(2);
			expect(held).toEqual(copies.map((copy) => ['pair', copy]));
		});
	});

	describe('as the item of a list', () => {
		const UPSTREAM = {
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.attrs, $.object))',
				"attrs: ($) => seq('with', '{', '}')",
				"object: ($) => seq('{', optional(seq($.pair, repeat(seq(',', $.pair)))), '}')",
				"pair: ($) => seq(field('key', choice($.word, $.num)), ':', field('value', $.word))",
				'word: () => /[a-z]+/',
				'num: () => /[0-9]+/'
			].join(', ')
		};
		const ITEM = "field('item', replace(copy($.pair), 'key:', $.word))";
		const listOf = async (tail: string) => {
			const config = `rules: { _attr_elements: ($) => seq(${ITEM}, repeat(seq(',', ${ITEM}))${tail}), attrs: ($) => seq('with', '{', optional(field('elements', alias($._attr_elements, $.attr_elements))), '}') }`;
			const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(UPSTREAM, config));
			const list = nodeMap.nodes.get('attr_elements')!;
			const copy = nodeMap.nodes.get('pair')!.foldedKinds?.find((kind) => kind.kind !== 'pair');
			const values = (storageNodeOf(list) as { readonly elements?: readonly NodeOrTerminal[] }).elements ?? storageNodeOf(list).slots.flatMap((slot) => slot.values);
			const held = values.flatMap((value) => (isNodeRef(value) ? [[storageKindOfRef(value.node), foldedKindOf(value, { nodes: nodeMap.nodes })?.kind] as const] : []));
			const items = builtTypeSurfaceOf(list, nodeMap, collectKindEntries(nodeMap, generatedIdTables))!.setters[0]!.input;
			return { copy: copy?.kind, held, items };
		};

		it.each([
			['with no trailing separator', ''],
			['with a trailing separator', ", optional(',')"]
		])('holds the source by the copy, its items the source narrowed, %s', async (_label, tail) => {
			const { copy, held, items } = await listOf(tail);
			expect(copy).toMatch(/^_pair_/);
			expect(held).toEqual([['pair', copy]]);
			expect(items).toBe('NonEmptyArray<{ readonly $type: TSKindId.Pair; readonly key: () => T.Word }>');
		});
	});

	describe('inside a copy of a hidden choice', () => {
		const UPSTREAM = {
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.dict_pattern, $.case_pattern))',
				'case_pattern: ($) => choice(alias($._simple_pattern, $.simple_pattern), $.keyword_pattern)',
				"keyword_pattern: ($) => seq('kw', $.word, '=', $._simple_pattern)",
				'_simple_pattern: ($) => choice($.dotted_name, $.list_pattern, alias($._wildcard_pattern, $.wildcard_pattern), $.num)',
				"_wildcard_pattern: () => '_'",
				"list_pattern: ($) => seq('[', $.case_pattern, ']')",
				"dotted_name: ($) => seq(field('qualifier', optional(seq($.word, '.'))), field('name', $.word))",
				"dict_pattern: ($) => seq('{', optional(seq($._key_value_pattern, repeat(seq(',', $._key_value_pattern)))), '}')",
				"_key_value_pattern: ($) => seq(field('key', $._simple_pattern), ':', field('value', $.case_pattern))",
				'num: () => /[0-9]+/'
			].join(', ')
		};
		const KEY = "edit(copy('_simple_pattern', { name: '_mapping_key' }), { '0': edit(copy('dotted_name'), { 'qualifier:': seq($.word, '.') }), '.': narrow.except(match('list_pattern')) })";
		const keyOf = async (declared: boolean, rules = UPSTREAM.rules) => {
			const bindings = `rules: { _mapping_key: ($) => ${KEY}, _key_value_pattern: ($) => seq(field('key', $._mapping_key), ':', field('value', $.case_pattern)) }`;
			const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar({ ...UPSTREAM, rules, ...(declared ? { supertypes: '$._simple_pattern' } : {}) }, '', { bindings }));
			const modules = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables } as never);
			const types = [printTypesInput(modules.types), printTypesInput(modules.internal), JSON.stringify(modules.kinds)].join('\n');
			const keys = types.split('\n').find((line) => line.trim().startsWith('readonly keys: () =>'))!;
			return { nodeMap, types, keys, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
		};

		it.each([
			['declared', true],
			['undeclared', false]
		])('folds into its source when the choice is %s, read as the source narrowed with no name of its own', async (_label, declared) => {
			const { nodeMap, types, keys, kindEntries } = await keyOf(declared);
			const dotted = nodeMap.nodes.get('dotted_name')!;
			const copy = nodeMap.nodes.get('_dotted_name_mapping_key')!;
			expect([copy.foldedInto, copy.userFacing, dotted.foldedKinds?.includes(copy), copy.irKey]).toEqual([dotted, false, true, undefined]);
			expect(types).not.toMatch(/\bDottedNameMappingKey\b/);
			expect(keys).toContain('{ readonly $type: TSKindId.DottedName; readonly qualifier: () => Word }');
			expect(foldMemberType(copy, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), '')).toEqual(
				objectType([
					{ name: '$type', readonly: true, type: qualifiedIdentifier('TSKindId', 'DottedName') },
					{ name: 'qualifier', readonly: true, type: functionType(typeIdentifier('Word')) }
				])
			);
			const word = nodeMap.nodes.get('word')!.kindId!;
			expect(compoundStructureRow(dotted as never, nodeMap, kindEntries)?.narrowings).toEqual([[expect.any(String), [['qualifier', [word], true]]]]);
		});

		it("takes its source's model type and admits its source's envelope at the key when the choice is undeclared", async () => {
			const { nodeMap, types } = await keyOf(false);
			const [key, source] = [nodeMap.nodes.get('_mapping_key')!, nodeMap.nodes.get('_simple_pattern')!];
			expect([key.foldedInto, key.irKey, key.modelType]).toEqual([source, undefined, source.modelType]);
			const config = types.split('\n').find((line) => line.includes('export type Config = WidenSlots<ConfigFor<TSKindId.DictPattern>'));
			expect(config).toContain('"keys": Admit<{ readonly $type: TSKindId.SimplePattern; readonly content: () => { readonly $type: TSKindId.DottedName; readonly qualifier: () => T.Word } | TSKindId.WildcardPattern | T.Num }>');
			expect(types).not.toMatch(/\bMappingKey\b/);
		});

		it('has no builder of its own, since its source builds it', async () => {
			const { nodeMap, kindEntries } = await keyOf(false);
			const emission = (kind: string) => classifyFactoryEmission(kind, nodeMap.nodes.get(kind)!, { nodeMap, kindEntries });
			expect(['_simple_pattern', '_mapping_key', '_dotted_name_mapping_key'].map(emission)).toEqual(['emit', 'skip-non-surface-kind', 'skip-non-surface-kind']);
		});

		it('is still that source where the hidden choice holds a choice of its own', async () => {
			const nested = UPSTREAM.rules.replace('$.wildcard_pattern), $.num)', '$.wildcard_pattern), choice($.num, $.name))').concat(", name: () => /@[a-z]+/");
			expect(nested).toContain('choice($.num, $.name)');
			const { nodeMap } = await keyOf(false, nested);
			const key = nodeMap.nodes.get('_mapping_key');
			expect([key?.foldedInto?.kind, key?.modelType]).toEqual(['_simple_pattern', 'envelope']);
		});
	});
});

describe('the copies the grammars show as their source', () => {
	it(
		"folds go's embedded pointer copy into pointer_type, and the field holds pointer_type by the copy",
		async () => {
			const { nodeMap } = await emitReadyModel('go');
			const pointer = nodeMap.nodes.get('pointer_type')!;
			expect(pointer.foldedKinds?.map((kind) => kind.kind)).toEqual(['pointer_type', '_pointer_type_field_declaration_arm']);
			const copy = nodeMap.nodes.get('_pointer_type_field_declaration_arm')!;
			expect([copy.foldedInto, copy.irKey]).toEqual([pointer, undefined]);
			expect(heldBy(nodeMap, 'field_declaration_arm', 'type')).toEqual([
				['pointer_type', '_pointer_type_field_declaration_arm'],
				['identifier', undefined],
				['qualified_type', undefined],
				['generic_type', undefined]
			]);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		"reads python's merged lambda body as holding a nested lambda only as lambda, the kind the merge shares with lambda_within_for_in_clause",
		async () => {
			const { nodeMap, kindEntries } = await emitReadyModel('python');
			const fold = nodeMap.nodes.get('lambda_expression')!;
			const body = compoundStructureRow(fold as never, nodeMap, kindEntries)?.narrowings?.find(([name]) => name === 'lambda')?.[1].find(([accessor]) => accessor === 'body');
			expect(body?.[3]).toEqual([[fold.kindId, ['lambda']]]);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		"lets a bare input reach the folded source only through the copy's slots",
		async () => {
			const { nodeMap, kindEntries } = await emitReadyModel('go');
			expect([...bareAcceptClosure(nodeMap, kindEntries).get('field_declaration_arm')!].sort()).toEqual(['generic_type', 'identifier', 'pointer_type', 'qualified_type']);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		"folds typescript's type-member semicolon into the automatic semicolon its renderAs entry shows it as",
		async () => {
			const { nodeMap } = await emitReadyModel('typescript');
			const shown = nodeMap.nodes.get('_automatic_semicolon')!;
			const token = nodeMap.nodes.get('_type_member_automatic_semicolon')!;
			expect([token.foldedInto, token.userFacing, token.irKey]).toEqual([shown, false, undefined]);
			expect(shown.foldedInto).toBeUndefined();
			expect(nodeMap.nodes.get('_function_signature_automatic_semicolon')!.foldedInto).toBeUndefined();
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'leaves a copy given a name of its own unfolded',
		async () => {
			const { nodeMap } = await emitReadyModel('typescript');
			expect([...nodeMap.nodes.values()].filter((node) => node.foldedKinds?.includes(node) === true).map((node) => node.kind)).toEqual(['pair', '_automatic_semicolon']);
			for (const named of ['setter_parameters', 'object_properties', 'object_pattern_properties']) {
				expect(nodeMap.nodes.get(named), named).toBeDefined();
				expect(nodeMap.nodes.get(named)!.foldedInto, named).toBeUndefined();
			}
		},
		FULL_PIPELINE_TIMEOUT
	);
});
