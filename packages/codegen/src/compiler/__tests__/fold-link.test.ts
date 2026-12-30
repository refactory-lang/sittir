import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { assemblePredicted, assembleUnsurfaced, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { join } from 'node:path';
import { REPO_ROOT } from '../../grammars.ts';
import { probeDiagnostics } from '../../typecheck.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { IR_STAND_IN } from '../../__tests__/helpers/ir-stand-in.ts';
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
import { heldSlotOf } from '../model/wrapper-chain.ts';
import { collectSitePreferences, registerOptions } from '../model/site-preferences.ts';
import { AbstractAssembledCompound, type AssembledSupertype, foldedKindOf, isNodeRef, slotMinimum, storageKindOfRef, storageNodeOf, type AssembledNode, type NodeOrTerminal } from '../model/node-map.ts';
import { builtTypeSurfaceOf, compoundStructureRow } from '../../emitters/factories.ts';
import { foldMemberType, foldNarrowingsOf, emitTypesModules, printTypesInput } from '../../emitters/types.ts';
import { functionType, literalType, lookupType, objectType, printTypeExpression, qualifiedIdentifier, typeIdentifier } from '../../emitters/type-expression.ts';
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

		const under = (first: unknown, other: unknown, either: unknown = BOTH, nested: Record<string, unknown> = {}) => {
			const { nodeMap, generatedIdTables } = assemblePredicted({
				...predictedRawGrammarOf({ program: SYM('holder'), holder: SEQ(STRING('h'), FIELD('held', SYM('either'))), either, ...nested, first, other, word: PATTERN('[a-z]+'), type_word: PATTERN('[A-Z][a-z]*') }, ['either']),
				bindingEffects: [{ kind: 'merge', name: 'path', kinds: ['first', 'other'], places: { first: 'First', other: 'Other' } }]
			} as RawGrammar);
			const supertype = storageNodeOf(nodeMap.nodes.get('either')!) as AssembledSupertype;
			const { types, internal } = emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables } as never);
			return {
				modules: { types: printTypesInput(types), typesInternal: printTypesInput(internal) },
				kinds: supertype.subtypes.flatMap((ref) => foldedKindOf(ref, nodeMap)?.kind ?? []),
				type: printTypesInput(types).match(/export type Either = ([^;]*);/)?.[1],
				refusals: compoundStructureRow(nodeMap.nodes.get('holder') as never, nodeMap, collectKindEntries(nodeMap, generatedIdTables))?.folds ?? []
			};
		};

		it.each([
			['directly', BOTH, {}],
			['through a hidden choice', CHOICE(SYM('_nested'), SYM('word')), { _nested: BOTH }]
		])('holds both when a slot of theirs admits different kinds, so neither is refused where the supertype is held: shown %s', (_label, either, nested) => {
			expect(under(qualified('::', 'word'), qualified('::', 'type_word'), either, nested)).toMatchObject({ kinds: ['first', 'other'], type: expect.stringMatching(/^Path\.First \| Path\.Other\b/), refusals: [] });
		});

		it('takes either of them by type where the supertype is held, strict and loose', () => {
			const { modules } = under(qualified('::', 'word'), qualified('::', 'type_word'));
			const flat = (text: string): string => text.replace(/from '\.\/([^']+)\.js'/g, "from './$1.ts'");
			const members = new Set([...`${modules.types}${modules.typesInternal}`.matchAll(/TSKindId\.(\w+)/g)].map(([, member]) => member));
			const probe = [
				"import type * as T from './types.ts';",
				'declare const first: T.Path.First.Bound;',
				'declare const other: T.Path.Other.Bound;',
				'declare const word: T.Word.Bound;',
				'export const held: readonly T.Holder.Config[] = [{ held: first }, { held: other }];',
				'export const loose: readonly T.Holder.Loose[] = [{ held: first }, { held: other }];',
				'// @ts-expect-error a word is neither',
				'export const refused: T.Holder.Config = { held: word };'
			].join('\n');
			const sources = {
				'types.ts': flat(modules.types),
				'types-internal.ts': flat(modules.typesInternal),
				'kinds.ts': `export enum TSKindId { ${[...members].join(', ')} }`,
				'is.ts': 'export interface KindMembers {}',
				'ir.ts': IR_STAND_IN,
				'probe.ts': probe
			};
			expect(probeDiagnostics({ extends: join(REPO_ROOT, 'tsconfig.json'), sources }, REPO_ROOT)).toEqual([]);
		});

		it('holds the first for both when every slot of theirs admits the same kinds', () => {
			expect(under(SEQ(FIELD('item', SYM('word')), { type: 'REPEAT1', content: barred }), SEQ(STRING('|'), FIELD('item', SYM('word')), REPEAT(barred)))).toMatchObject({ kinds: ['first'], refusals: [] });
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
		return { nodeMap, generatedIdTables, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
	};
	const assembledWith = async (holder: string, pair = PAIR): Promise<NodeMap> => (await assembledRowsWith(holder, pair)).nodeMap;
	const NESTED_PAIR = "seq('(', field('left', choice($.word, $.other, $.pair)), optional(field('right', $.word)), ')')";
	const nestedHolder = (inner: string) => `seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, $._inner)))), _inner: ($) => replace(copy($.pair), 'left:', ${inner})`;

	it('folds into its source when it narrows it: the copy is a kind under the source, and its holder holds the source by the copy', async () => {
		const nodeMap = await assembledWith("seq('h', field('pair', replace(copy($.pair), 'left:', $.word)))");
		const pair = nodeMap.nodes.get('pair')!;
		const copy = nodeMap.nodes.get('_pair_holder')!;
		expect(pair.foldedKinds?.map((kind) => kind.kind)).toEqual(['pair', '_pair_holder']);
		expect([copy.foldedInto, copy.userFacing, pair.foldedInto]).toEqual([pair, false, undefined]);
		expect(heldBy(nodeMap, 'holder', 'pair')).toEqual([['pair', '_pair_holder']]);
	});

	it('stands beside its source where every place that holds it holds its source too: it folds whole, its source keeps no kind under it, the slot holds the source once, and the bindings model carries the fact', async () => {
		const { nodeMap, generatedIdTables } = await assembledRowsWith("seq('h', field('pair', choice($.pair, replace(copy($.pair), 'left:', $.word))))");
		const pair = nodeMap.nodes.get('pair')!;
		const copy = nodeMap.nodes.get('_pair_holder')!;
		expect([copy.standsBesideSource, copy.foldsWhole, copy.foldedInto, copy.userFacing, pair.foldedKinds]).toEqual([true, true, pair, false, undefined]);
		expect(heldBy(nodeMap, 'holder', 'pair')).toEqual([['pair', undefined]]);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: {}, supertypes: [] });
		expect([model.get('pair')!.standsBesideSource, model.get('_pair_holder')!.standsBesideSource]).toEqual([undefined, true]);
	});

	it('is refused when it narrows its source and stands beside it in one place and without it in another, since one text would read as either kind', async () => {
		const holder = "seq('h', field('pair', choice($.pair, $._narrow)), field('next', $._narrow)), _narrow: ($) => replace(copy($.pair), 'left:', $.word)";
		await expect(assembledWith(holder)).rejects.toThrow(/shown-copy-beside-source-in-part: _pair_narrow is shown as pair and narrows it, and it stands beside pair at holder\.pair but without it at holder\.next/);
	});

	it("lets a bare input reach the source only through the copy's slots", async () => {
		const { nodeMap, kindEntries } = await assembledRowsWith("seq('h', field('pair', replace(copy($.pair), 'left:', $.word)))", "seq('(', field('left', choice($.word, $.other)), ')')");
		const taken = bareAcceptClosure(nodeMap, kindEntries);
		expect([...taken.get('pair')!].sort()).toEqual(['other', 'word']);
		expect([...taken.get('holder')!].sort()).toEqual(['pair', 'word']);
	});

	it.each([
		['admits a kind its source slot does not', "seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, $.num))))", /left admits num, which the source slot does not/],
		[
			'holds a slot its source does not',
			"seq('h', field('pair', replace(copy($.pair), '3', seq(')', field('extra', $.num)))))",
			/its shape is not the source shape: 'pair' has slot 'left' \(required, one\) where '_pair_holder' has slot 'extra' \(required, one\)/
		],
		['holds itself', "seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, replace(copy($.pair), 'left:', $.word)))))", /left admits _pair_holder, which the source slot does not/],
		['holds a copy that widens its own source', nestedHolder('choice($.word, $.num)'), /left admits _pair_inner, which the source slot does not/],
		['writes a token in a slot that its source does not', "seq('h', field('pair', replace(copy($.pair), 'left:', choice($.word, seq('!', $.other)))))", /left is not written as the source writes it/]
	])('is refused when it %s, so its author gives it a name of its own', async (_label, holder, reason) => {
		const refusal = assembledWith(holder, NESTED_PAIR);
		await expect(refusal).rejects.toThrow(/shown-copy-not-narrowing: _pair_holder is shown as pair but does not narrow it: /);
		await expect(refusal).rejects.toThrow(reason);
	});

	it('folds into its source when it leaves out a slot its source may leave out', async () => {
		const nodeMap = await assembledWith("seq('h', field('pair', edit(copy($.pair), { 2: blank() })))");
		expect(nodeMap.nodes.get('_pair_holder')!.foldedInto).toBe(nodeMap.nodes.get('pair'));
		expect(nodeMap.nodes.get('_pair_holder')!.foldsWhole).toBe(false);
	});

	it('is refused when it leaves out a slot its source requires', async () => {
		await expect(assembledWith("seq('h', field('pair', edit(copy($.pair), { 1: blank() })))")).rejects.toThrow(
			/shown-copy-not-narrowing: _pair_holder is shown as pair but does not narrow it: its shape is not the source shape: 'pair' has slot 'left' \(required, one\) where '_pair_holder' has slot 'right' \(optional, one\)/
		);
	});

	describe('where only the last item of its source may be of a kind', () => {
		const LAST_NUM = "seq(repeat(seq(field('item', $.word), ',')), field('item', choice($.word, $.num)), optional(','))";
		const listHolding = (list: string) => assembledWith(`seq('h', field('pair', replace(copy($.pair), '.', seq(${list}))))`, LAST_NUM);

		it('folds when it never takes that kind', async () => {
			const nodeMap = await listHolding("repeat(seq(field('item', $.word), ',')), field('item', $.word), optional(',')");
			expect(nodeMap.nodes.get('_pair_holder')!.foldedInto).toBe(nodeMap.nodes.get('pair'));
		});

		it('is refused when it takes that kind at every position', async () => {
			await expect(listHolding("field('item', choice($.word, $.num)), repeat(seq(',', field('item', choice($.word, $.num)))), optional(',')")).rejects.toThrow(
				/item holds num at every position, where the source slot holds it only at the last one/
			);
		});
	});

	const LIST = "seq(field('item', $.word), repeat1(seq('|', field('item', $.word))))";
	const LEADING_LIST = "seq('|', field('item', $.word), repeat(seq('|', field('item', $.word))))";
	it.each([
		['also ends its list with the separator', "seq(field('item', $.word), repeat1(seq('|', field('item', $.word))), '|')", LIST, /its shape is not the source shape: 'pair' and '_pair_holder' have different templates/],
		['leads its list with the separator where its source does not', LEADING_LIST, LIST, /'pair' has slot 'item' \(required, two or more\) where '_pair_holder' has slot 'item' \(required, several\)/],
		['does not lead its list with the separator where its source does', LIST, LEADING_LIST, /its shape is not the source shape: 'pair' and '_pair_holder' have different templates/]
	])('is refused when it %s, since a copy is written by its source template', async (_label, list, source, reason) => {
		const refusal = assembledWith(`seq('h', field('pair', replace(copy($.pair), '.', ${list})))`, source);
		await expect(refusal).rejects.toThrow(/shown-copy-not-narrowing: _pair_holder is shown as pair but does not narrow it: /);
		await expect(refusal).rejects.toThrow(reason);
	});

	describe('where its source writes a token in the slot', () => {
		const MARKED = "seq('(', field('left', choice($.word, seq('!', $.num))), optional(field('right', $.word)), ')')";
		const leftHolding = (left: string) => assembledWith(`seq('h', field('pair', replace(copy($.pair), 'left:', ${left})))`, MARKED);

		it('folds when it keeps the arm with the token', async () => {
			const nodeMap = await leftHolding("seq('!', $.num)");
			expect(nodeMap.nodes.get('_pair_holder')!.foldedInto).toBe(nodeMap.nodes.get('pair'));
		});

		it.each([
			['may leave the token out', "choice($.word, seq(optional('!'), $.num))", /left may be left out, where the source slot may not/],
			['writes another token', "choice($.word, seq('?', $.num))", /left admits .*, which the source slot does not/]
		])('is refused when it %s', async (_label, left, reason) => {
			await expect(leftHolding(left)).rejects.toThrow(reason);
		});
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

	it('is its source where a supertype shows both, since the supertype is the only place that holds it', async () => {
		const upstream = {
			extras: '/\\s/',
			supertypes: '$.either',
			rules: `source: ($) => repeat(seq('h', $.either)), either: ($) => choice($.pair, $.other), pair: ($) => ${PAIR}, other: ($) => seq('o', $.word)`
		};
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { either: ($) => choice($.pair, replace(copy($.pair), 'left:', $.word), $.other) }`));
		const { subtypes } = storageNodeOf(nodeMap.nodes.get('either')!) as AssembledSupertype;
		expect(subtypes.map((ref) => [storageKindOfRef(ref.node), foldedKindOf(ref, nodeMap)?.kind])).toEqual([
			['pair', undefined],
			['pair', undefined],
			['other', undefined]
		]);
		expect(nodeMap.nodes.get('_pair_either')!.standsBesideSource).toBe(true);
	});

	describe('where its source slot holds a copy too', () => {
		const heldCopies = async (sourceHolds: string, copyHolds: string, inner = "seq('(', field('item', choice($.word, $.num, $.mark)), ')')") => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.outer, $.user, $.other)), user: ($) => seq('u', $.outer), outer: ($) => seq('o', $.inner), other: ($) => seq('x', $.inner), inner: ($) => ${inner}, num: () => /[0-9]+/, mark: () => /[%$]/`
			};
			const raw = await evaluateTempGrammar(upstream, `rules: { outer: ($) => seq('o', field('inner', ${sourceHolds})), user: ($) => seq('u', field('outer', replace(copy($.outer), 'inner:', ${copyHolds}))) }`);
			return assemblePredicted(raw).nodeMap;
		};
		const item = (kinds: string) => `replace(copy($.inner), 'item:', ${kinds})`;
		const LIST = "seq('(', field('item', choice($.word, $.num)), repeat(seq('+', field('item', choice($.word, $.num)))), ')')";
		const one = (kinds: string) => `edit(copy($.inner), { 2: blank(), 'item:': ${kinds} })`;
		const several = (kinds: string) => `edit(copy($.inner), { 'item:': ${kinds} })`;

		it.each([
			['fewer kinds than that copy', item('choice($.word, $.num)'), item('$.word'), undefined],
			['one item of the kinds that copy lists', several('choice($.word, $.num)'), one('$.word'), LIST],
			['one item where that copy holds one', one('choice($.word, $.num)'), one('$.word'), LIST]
		])('folds when it holds %s', async (_label, sourceHolds, copyHolds, inner) => {
			const nodeMap = await heldCopies(sourceHolds, copyHolds, inner);
			expect(nodeMap.nodes.get('_outer_user')!.foldedInto).toBe(nodeMap.nodes.get('outer'));
		});

		it.each([
			['other kinds than that copy', item('$.word'), item('$.num'), undefined],
			['one kind that copy holds and one it does not', item('choice($.word, $.num)'), item('choice($.word, $.mark)'), undefined],
			['several items where that copy holds one', one('$.word'), several('$.word'), LIST]
		])('is refused when it holds %s', async (_label, sourceHolds, copyHolds, inner) => {
			await expect(heldCopies(sourceHolds, copyHolds, inner)).rejects.toThrow(
				/shown-copy-not-narrowing: _outer_user is shown as outer but does not narrow it: inner holds _inner_user, which is not within the _inner_outer the source slot holds/
			);
		});
	});

	describe('where the arms of its source slot hold different copies of one kind', () => {
		const held = (copy: string) => `field('inner', alias($.${copy}, $.inner))`;
		const listed = (copy: string) => `seq(${held(copy)}, repeat1(seq('+', ${held(copy)})))`;
		const WORDS_OR_ONE_NUM = `choice(${listed('_words')}, ${held('_nums')})`;
		const armsWith = async (copyHolds: string) => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.outer, $.user, $.other)), user: ($) => seq('u', $.outer), outer: ($) => seq('o', $.inner), other: ($) => seq('x', $.inner), inner: ($) => seq('(', field('item', choice($.word, $.num)), ')'), num: () => /[0-9]+/`
			};
			const copies = "_words: ($) => replace(copy($.inner, { name: '_words' }), 'item:', $.word), _nums: ($) => replace(copy($.inner, { name: '_nums' }), 'item:', $.num)";
			const raw = await evaluateTempGrammar(upstream, `rules: { ${copies}, outer: ($) => seq('o', ${WORDS_OR_ONE_NUM}), user: ($) => seq('u', field('outer', replace(copy($.outer), '1', ${copyHolds}))) }`);
			return assemblePredicted(raw).nodeMap;
		};

		it.each([
			['the arm that holds one', held('_nums')],
			['the arm that lists two or more', listed('_words')]
		])('folds when it keeps %s', async (_label, copyHolds) => {
			const nodeMap = await armsWith(copyHolds);
			expect(nodeMap.nodes.get('_outer_user')!.foldedInto).toBe(nodeMap.nodes.get('outer'));
		});

		it.each([
			['one of the copy its source only lists', held('_words')],
			['each copy as many times as its source holds the other', `choice(${listed('_nums')}, ${held('_words')})`]
		])('is refused when it holds %s', async (_label, copyHolds) => {
			await expect(armsWith(copyHolds)).rejects.toThrow(/shown-copy-not-narrowing: _outer_user is shown as outer but does not narrow it: inner holds /);
		});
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

	const DOTTED = "seq(field('object', choice($.word, $.dotted)), '.', field('property', choice($.word, alias('default', $.word))))";
	const plainWords = (copy: string) => `replace(replace(copy($.dotted), 'object:', choice($.word, ${copy})), 'property:', $.word)`;
	const dottedRowsWith = async (rules: string, dotted = DOTTED) => {
		const upstream = {
			extras: '/\\s/',
			rules: `source: ($) => repeat(choice($.holder, $.other)), holder: ($) => seq('h', field('name', $.dotted)), dotted: ($) => ${dotted}, num: () => /[0-9]+/, other: ($) => seq('o', field('name', $.dotted), $.num)`
		};
		const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { ${rules} }`));
		hydrateSlotRefs(nodeMap);
		return { nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
	};
	const expectWhole = ({ nodeMap, kindEntries }: Awaited<ReturnType<typeof dottedRowsWith>>, copies: readonly string[]): void => {
		const dotted = nodeMap.nodes.get('dotted')!;
		expect(dotted.foldedKinds?.map((kind) => kind.kind).sort()).toEqual([...copies, 'dotted'].sort());
		for (const kind of copies) {
			const copy = nodeMap.nodes.get(kind)!;
			expect([copy.foldedInto, copy.userFacing, copy.irKey]).toEqual([dotted, false, undefined]);
		}
		expect(heldBy(nodeMap, 'holder', 'name')).toEqual([['dotted', 'dotted']]);
		expect([...foldNarrowingsOf(nodeMap, kindEntries).keys()].map((kind) => kind.kind)).toEqual([]);
		expect(compoundStructureRow(dotted as never, nodeMap, kindEntries)?.narrowings ?? []).toEqual([]);
		expect(compoundStructureRow(nodeMap.nodes.get('holder') as never, nodeMap, kindEntries)?.folds ?? []).toEqual([]);
	};

	it('folds when it holds itself and only its words are fewer: no kind differs, so it has no narrowing and its holder holds the whole source', async () => {
		const rows = await dottedRowsWith(`holder: ($) => seq('h', field('name', ${plainWords('copy($.dotted)')}))`);
		expectWhole(rows, ['_dotted_holder']);
		expect(heldBy(rows.nodeMap, '_dotted_holder', 'object')).toContainEqual(['dotted', 'dotted']);
	});

	it('folds when one slot holds both itself and its source, which are one kind there', async () => {
		const rows = await dottedRowsWith(`holder: ($) => seq('h', field('name', ${plainWords('copy($.dotted), $.dotted')}))`);
		expectWhole(rows, ['_dotted_holder']);
	});

	it('folds when it narrows one slot, and in another holds the whole of a kind its source holds a copy of that admits as much', async () => {
		const upstream = {
			extras: '/\\s/',
			rules: `source: ($) => repeat(choice($.outer, $.user)), user: ($) => seq('u', $.outer), outer: ($) => seq('o', $.dotted, field('tail', choice($.word, $.num))), dotted: ($) => ${DOTTED}, num: () => /[0-9]+/`
		};
		const tail = "field('tail', choice($.word, $.num))";
		const rules = `outer: ($) => seq('o', field('inner', ${plainWords('copy($.dotted)')}), ${tail}), user: ($) => seq('u', field('outer', replace(replace(copy($.outer), 'inner:', $.dotted), 'tail:', $.word)))`;
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { ${rules} }`));
		const [outer, copy] = ['outer', '_outer_user'].map((kind) => nodeMap.nodes.get(kind)!);
		expect([copy!.foldedInto, copy!.foldsWhole]).toEqual([outer, false]);
	});

	it('folds when it holds itself beside a copy that admits less, since the two admit what the source does', async () => {
		const own = "replace(copy('dotted', { name: '_shown' }), 'object:', choice($.word, alias($._shown, $.dotted), alias($._short, $.dotted)))";
		const rows = await dottedRowsWith(`holder: ($) => seq('h', field('name', alias($._shown, $.dotted))), _shown: ($) => ${own}, _short: ($) => replace(copy('dotted', { name: '_short' }), 'object:', $.word)`);
		const [dotted, shown, short] = ['dotted', '_shown', '_short'].map((kind) => rows.nodeMap.nodes.get(kind)!);
		expect([shown!.foldedInto, shown!.foldsWhole]).toEqual([dotted, true]);
		expect([short!.foldedInto, short!.foldsWhole]).toEqual([dotted, false]);
	});

	it('folds when it holds itself through another copy, where neither admits fewer kinds', async () => {
		const rows = await dottedRowsWith(`holder: ($) => seq('h', field('name', ${plainWords('$._inner')})), _inner: ($) => ${plainWords('$._outer')}, _outer: ($) => ${plainWords('$._inner')}`);
		expect(rows.nodeMap.nodes.get('dotted')!.foldedKinds!.length).toBeGreaterThan(2);
		expect([...foldNarrowingsOf(rows.nodeMap, rows.kindEntries).keys()].map((kind) => kind.kind)).toEqual([]);
	});

	it.each([
		['admits fewer kinds', "choice($.word, $.dotted, $.num)", 'choice($.word, copy($.dotted))'],
		['requires a slot its source does not', 'optional(choice($.word, $.dotted))', 'choice($.word, copy($.dotted))']
	])('is refused when it holds itself and %s, since its narrowing would name itself', async (_label, object, own) => {
		const dotted = DOTTED.replace('choice($.word, $.dotted)', object);
		await expect(dottedRowsWith(`holder: ($) => seq('h', field('name', replace(copy($.dotted), 'object:', ${own})))`, dotted)).rejects.toThrow(
			/shown-copy-not-narrowing: _dotted_holder is shown as dotted but does not narrow it: object admits _dotted_holder, which the source slot does not/
		);
	});

	describe('where the source is a hidden rule with a shown name', () => {
		const ITEMS = "seq(field('item', choice($.word, $.num)), repeat(seq('+', field('item', choice($.word, $.num)))))";
		const listsWith = async (rules: string, more = '', body = ITEMS) => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.whole, $.part, $.other)), whole: ($) => seq('w', field('items', alias($._items, $.items))), part: ($) => seq('p', field('items', $.word)), other: ($) => seq('o', $.num), _items: ($) => ${body}, num: () => /[0-9]+/${more}`
			};
			const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, rules === '' ? '' : `rules: { ${rules} }`));
			hydrateSlotRefs(nodeMap);
			return { nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
		};
		const partHolding = (copy: string) => `part: ($) => seq('p', field('items', alias(${copy}, $.items)))`;
		const NARROWED = "edit(copy('_items'), { 'item:': $.word })";

		it('keeps the name the source is shown under, and folds the copy into it', async () => {
			const alone = await listsWith('');
			const { nodeMap } = await listsWith(partHolding(NARROWED));
			const items = nodeMap.nodes.get('items')!;
			expect(nodeMap.nodes.has('_items')).toBe(false);
			expect([items.modelType, items.kindId === undefined, items.typeName, items.irKey]).toEqual([alone.nodeMap.nodes.get('items')!.modelType, false, 'Items', 'items']);
			expect(items.foldedKinds?.map((kind) => kind.kind)).toEqual(['items', '_items_part']);
			const copy = nodeMap.nodes.get('_items_part')!;
			expect([copy.foldedInto, copy.userFacing, copy.irKey]).toEqual([items, false, undefined]);
			expect(heldBy(nodeMap, 'part', 'items')).toEqual([['items', '_items_part']]);
			expect(heldBy(nodeMap, 'whole', 'items')).toEqual([['items', 'items']]);
		});

		it('folds a copy of a copy into it too', async () => {
			const { nodeMap } = await listsWith(
				`${partHolding('$._narrow')}, _narrow: ($) => ${NARROWED.replace("copy('_items')", "copy('_items', { name: '_narrow' })")}, other: ($) => seq('o', field('items', alias(edit(copy('_narrow'), { 'item:': $.word }), $.items)))`
			);
			expect(nodeMap.nodes.get('items')!.foldedKinds!.map((kind) => kind.kind)).toEqual(['items', '_narrow', '_narrow_other']);
		});

		it('is refused when it admits a kind its source does not', async () => {
			await expect(listsWith(partHolding("edit(copy('_items'), { 'item:': choice($.word, $.num, $.whole) })"))).rejects.toThrow(
				/shown-copy-not-narrowing: _items_part is shown as items but does not narrow it: item admits whole, which the source slot does not/
			);
		});

		describe('and the copy keeps one item of its list', () => {
			const ONE_ITEM = "edit(copy('_items'), { 1: blank() })";
			const LISTED = (kind: string) => `seq(field('item', ${kind}), repeat1(seq('+', field('item', ${kind}))))`;
			const ANY = (kind: string) => `seq(field('item', ${kind}), repeat(seq('+', field('item', ${kind}))))`;
			const readsOf = ({ nodeMap, kindEntries }: Awaited<ReturnType<typeof listsWith>>) => compoundStructureRow(nodeMap.nodes.get('items') as never, nodeMap, kindEntries)?.narrowings;

			it('folds: its slot stays the list, held to one item where the copy stands', async () => {
				const rows = await listsWith(partHolding(ONE_ITEM));
				const { nodeMap, kindEntries } = rows;
				const [items, copy, word, num] = ['items', '_items_part', 'word', 'num'].map((kind) => nodeMap.nodes.get(kind)!);
				expect(copy!.foldedInto).toBe(items);
				expect(storageNodeOf(copy!).slots.map(({ name, propertyName, multiple, required }) => [name, propertyName, multiple, required])).toEqual([['item', 'items', true, true]]);
				expect(printTypeExpression(foldMemberType(copy!, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.'))).toBe('{ readonly $type: TSKindId.Items; readonly items: () => readonly [T.Word | T.Num] }');
				expect(readsOf(rows)).toEqual([['a items whose items is one word / num', [['items', [word!.kindId, num!.kindId].sort((a, b) => a! - b!), true, [], 1]]]]);
				expect(compoundStructureRow(nodeMap.nodes.get('part') as never, nodeMap, kindEntries)?.folds).toEqual([[expect.any(String), 'part.items', items!.kindId, ['a items whose items is one word / num']]]);
			});

			it.each([
				['a list between brackets, with no separator', "seq('[', repeat1(field('item', $.word)), ']')", "replace(copy('_items'), '1', field('item', $.word))", 'readonly [T.Word]', 'one word', true],
				['a list that may be empty, held to one item', "seq('[', repeat(field('item', $.word)), ']')", "replace(copy('_items'), '1', field('item', $.word))", 'readonly [T.Word]', 'one word', true],
				['a list that may be empty, held to one item or none', "seq('[', repeat(field('item', $.word)), ']')", "replace(copy('_items'), '1', optional(field('item', $.word)))", 'readonly [T.Word] | readonly []', 'one word or absent', false]
			])('folds %s', async (_label, body, copy, type, read, required) => {
				const rows = await listsWith(partHolding(copy), '', body);
				const { nodeMap, kindEntries } = rows;
				expect(printTypeExpression(foldMemberType(nodeMap.nodes.get('_items_part')!, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.'))).toBe(`{ readonly $type: TSKindId.Items; readonly items: () => ${type} }`);
				expect(readsOf(rows)).toEqual([[`a items whose items is ${read}`, [['items', [nodeMap.nodes.get('word')!.kindId], required, [], 1]]]]);
			});

			it('folds where the copy drops the arm that lists two or more, and keeps the ones that hold a lone item', async () => {
				const rows = await listsWith(
					partHolding("edit(copy('_items'), { '.': (_, items) => choice(...items.members.slice(1)) })"),
					'',
					"choice(seq(field('item', $.word), repeat1(seq('+', field('item', $.word)))), field('item', $.num), field('item', $.whole))"
				);
				const { nodeMap, kindEntries } = rows;
				const [num, whole] = ['num', 'whole'].map((kind) => nodeMap.nodes.get(kind)!.kindId!);
				expect(printTypeExpression(foldMemberType(nodeMap.nodes.get('_items_part')!, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.'))).toBe('{ readonly $type: TSKindId.Items; readonly items: () => readonly [T.Num | T.Whole] }');
				expect(readsOf(rows)?.map(([, reads]) => reads)).toEqual([[['items', [num!, whole!].sort((a, b) => a - b), true, [], 1]]]);
			});

			it.each([
				['the kind it keeps once is one the source also holds once', "choice(seq(field('item', $.word), repeat1(seq('+', field('item', $.word)))), field('item', $.word), field('item', $.num))", "replace(copy('_items'), '.', field('item', $.word))"],
				['it keeps the list of two or more, with fewer kinds', "choice(seq(field('item', choice($.word, $.num)), repeat1(seq('+', field('item', choice($.word, $.num))))), field('item', $.num))", "edit(copy('_items'), { '.': (_, items) => items.members[0], 'item:': $.word })"],
				['it keeps the list of any number, beside one of two or more', `choice(${LISTED('$.word')}, ${ANY('$.num')})`, `replace(copy('_items'), '.', ${ANY('$.num')})`],
				['it keeps one arm, before a mark in the same slot', `seq(choice(field('item', $.word), ${LISTED('$.num')}), '-', field('item', $.other))`, `replace(copy('_items'), '0', ${LISTED('$.num')})`]
			])('folds where %s', async (_label, body, copy) => {
				const { nodeMap } = await listsWith(partHolding(copy), '', body);
				expect(nodeMap.nodes.get('_items_part')!.foldedInto).toBe(nodeMap.nodes.get('items'));
			});

			it.each([
				['once a kind the source lists only two or more of', "choice(seq(field('item', $.word), repeat1(seq('+', field('item', $.word)))), field('item', $.num))", "replace(copy('_items'), '.', field('item', $.word))", 'item holds one word, where the source slot holds two or more'],
				['the same kinds with their counts exchanged', "choice(seq(field('item', $.word), repeat1(seq('+', field('item', $.word)))), field('item', $.num))", "replace(copy('_items'), '.', choice(seq(field('item', $.num), repeat1(seq('+', field('item', $.num)))), field('item', $.word)))", 'where the source slot holds'],
				['any number of a kind the source holds only once', "choice(seq(field('item', $.word), repeat1(seq('+', field('item', $.word)))), field('item', $.num))", "replace(copy('_items'), '.', seq(field('item', $.num), repeat1(seq('+', field('item', $.num)))))", 'item holds two or more num, where the source slot holds one'],
				['one of a kind the source lists two or more of, beside a list of any number', `choice(${LISTED('$.word')}, ${ANY('$.num')})`, "replace(copy('_items'), '.', field('item', $.word))", 'item holds one word, where the source slot holds two or more'],
				['the same kinds, one list of any number and one of two or more, exchanged', `choice(${LISTED('$.word')}, ${ANY('$.num')})`, `replace(copy('_items'), '.', choice(${LISTED('$.num')}, ${ANY('$.word')}))`, 'item holds one or more word, where the source slot holds two or more'],
				['in one list the kinds its source lists apart', `choice(${ANY('$.word')}, ${ANY('$.num')})`, `replace(copy('_items'), '.', ${ANY('choice($.word, $.num)')})`, 'item holds one or more num, word, which no one arm of the source slot does'],
				['the same kinds with their counts exchanged, before a mark in the same slot', `seq(choice(field('item', $.word), ${LISTED('$.num')}), '-', field('item', $.other))`, `replace(copy('_items'), '.', seq(choice(field('item', $.num), ${LISTED('$.word')}), '-', field('item', $.other)))`, 'item holds one num, where the source slot holds two or more'],
				['a kind its source holds in another place of the slot', "seq(field('item', $.word), '-', field('item', $.num))", "replace(copy('_items'), '.', seq(field('item', $.num), '-', field('item', $.word)))", 'item admits num, which the source slot does not']
			])('is refused where it keeps %s', async (_label, body, copy, reason) => {
				const refusal = await listsWith(partHolding(copy), '', body).then(() => 'folds', (error: Error) => error.message);
				expect(refusal).toContain('shown-copy-not-narrowing: _items_part is shown as items but does not narrow it: ');
				expect(refusal).toContain(reason);
			});

			it('folds with fewer kinds too', async () => {
				const rows = await listsWith(partHolding("edit(copy('_items'), { 1: blank(), 'item:': $.word })"));
				expect(readsOf(rows)).toEqual([['a items whose items is one word', [['items', [rows.nodeMap.nodes.get('word')!.kindId], true, [], 1]]]]);
			});

			const WORD = "field('item', $.word)";
			const LONE_TAKES_COMMA = `seq(seq(${WORD}, ','), repeat(seq(${WORD}, ',')), optional(${WORD}))`;
			const MAY_TRAIL = `seq(${WORD}, repeat(seq(',', ${WORD})), optional(','))`;
			const TWO_OR_MORE = `seq(${WORD}, repeat1(seq('+', ${WORD})))`;

			it.each([
				['a lone item takes a separator the copy drops', LONE_TAKES_COMMA, "edit(copy('_items'), { 1: blank(), 2: blank(), '0/1': blank() })", 'different templates'],
				['a lone item takes a separator, which the copy keeps', LONE_TAKES_COMMA, "edit(copy('_items'), { 1: blank(), 2: blank() })", "(required, several) where '_items_part' has slot 'item' (required, one)"],
				['a separator may follow the last item, and the copy drops it', MAY_TRAIL, "edit(copy('_items'), { 1: blank(), 2: blank() })", 'different templates'],
				['the source holds two or more', TWO_OR_MORE, "edit(copy('_items'), { 1: blank() })", "(required, two or more) where '_items_part' has slot 'item' (required, several)"],
				['the source holds two or more and the copy any number', TWO_OR_MORE, "replace(copy('_items'), '1', repeat(seq('+', field('item', $.word))))", "(required, two or more) where '_items_part' has slot 'item' (required, several)"],
				['the copy keeps two items', undefined, "replace(copy('_items'), '1', seq('+', field('item', choice($.word, $.num))))", "(required, several) where '_items_part' has slot 'item'"],
				['the items are fixed marks, which the slot counts', "seq('[', repeat1(field('item', '*')), ']')", "replace(copy('_items'), '1', field('item', '*'))", "(required, several) where '_items_part' has no more slots"],
				['the slot is filled by two lists, each held to one item', `seq(${ITEMS}, '-', ${ITEMS})`, "edit(copy('_items'), { '0/1': blank(), '2/1': blank() })", "(required, several) where '_items_part' has slot 'item' (required, one)"],
				['the items are one of several fixed marks, which the slot holds as a set', "seq('[', repeat1(field('item', choice('*', '-'))), ']')", "replace(copy('_items'), '1', field('item', choice('*', '-')))", 'item holds only fixed texts, which the source does not store as a list']
			])('is refused where %s', async (_label, body, copy, reason) => {
				const refusal = await listsWith(partHolding(copy), '', body).then(() => 'folds', (error: Error) => error.message);
				expect(refusal).toContain('shown-copy-not-narrowing: _items_part is shown as items but does not narrow it: ');
				expect(refusal).toContain(reason);
			});
		});

		it.each([
			['fewer kinds', "edit(copy('_items'), { 'item:': $.word })"],
			['one item', "replace(copy('_items'), '.', field('item', $.word))"]
		])('is refused with %s where the source is one repeat and nothing else, which the parser keeps no kind for', async (_label, copy) => {
			await expect(listsWith(partHolding(copy), '', "repeat1(field('item', choice($.word, $.num)))")).rejects.toThrow(
				/shown-copy-not-narrowing: _items_part is shown as items, as its source _items is, but _items is one repeat and nothing else/
			);
		});

		it('is refused under a name another rule is shown as, which it is no copy of', async () => {
			await expect(listsWith(partHolding("edit(copy('_others'), { 'item:': $.word })"), `, _others: ($) => ${ITEMS.replaceAll('$.num', '$.other')}, lone: ($) => $._others`)).rejects.toThrow(
				/alias-envelope-storage-count: alias envelope 'items' has 2 storages/
			);
		});
	});

	describe('where the source reads the narrowed slot through the kind it holds', () => {
		const ITEM = "field('item', choice($.word, $.num))";
		const LIST = `seq(${ITEM}, repeat(seq('+', ${ITEM})))`;
		const readThrough = async (items: string, copy: string, dyn = "field('items', $.items)") => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.dyn, $.ref)), dyn: ($) => seq('dyn', ${dyn}), ref: ($) => seq('&', field('type', $.dyn)), items: ($) => ${items}, num: () => /[0-9]+/`
			};
			const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { ref: ($) => seq('&', field('type', edit(copy('dyn'), { 'items:': alias(${copy}, $.items) }))) }`));
			hydrateSlotRefs(nodeMap);
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const rowOf = (kind: string) => compoundStructureRow(nodeMap.nodes.get(kind) as never, nodeMap, kindEntries);
			const types = printTypesInput(emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables } as never).types);
			const ref = types.slice(types.indexOf('export interface Ref {'));
			const memberOf = (name: string) => ref.slice(0, ref.indexOf('\n}')).split('\n').find((line) => line.trim().startsWith(name))?.trim();
			const id = (kind: string) => nodeMap.nodes.get(kind)!.kindId!;
			return { rowOf, id, memberOf, narrowed: printTypeExpression(foldMemberType(nodeMap.nodes.get('_dyn_ref')!, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.')) };
		};

		it.each([
			['holds one item of its list', LIST, "edit(copy('items'), { 1: blank() })", 'readonly [T.Word | T.Num]', 'a dyn whose items is one word / num', ['word', 'num'], [[], 1]],
			['holds fewer kinds in its list', LIST, "edit(copy('items'), { 'item:': $.word })", 'NonEmptyArray<T.Word>', 'a dyn whose items is word', ['word'], []],
			['holds fewer kinds than its one node', `seq('<', ${ITEM}, '>')`, "edit(copy('items'), { 'item:': $.word })", 'T.Word', 'a dyn whose items is word', ['word'], []]
		])('narrows that read, and what a builder takes for it, where the copy %s', async (_label, items, copy, type, name, kinds, rest) => {
			const { rowOf, id, memberOf, narrowed } = await readThrough(items, copy);
			expect(narrowed).toBe(`{ readonly $type: TSKindId.Dyn; readonly items: () => ${type} }`);
			expect(rowOf('dyn')?.narrowings).toEqual([[name, [['items', kinds.map(id).sort((a, b) => a - b), true, ...rest]]]]);
			expect(rowOf('ref')?.folds).toEqual([['_type', 'ref.type', id('dyn'), [name]]]);
			expect(memberOf('readonly type: () =>')).toBe(`readonly type: () => ${type.replaceAll('T.', '')};`);
			expect(memberOf('readonly type: ')).toBe(`readonly type: ${type.replaceAll('T.', '')};`);
		});

		const refTypes = async (list: string): Promise<string> => {
			const upstream = { extras: '/\\s/', rules: `source: ($) => repeat(choice($.dyn, $.ref)), dyn: ($) => seq('dyn', field('items', $.items)), ref: ($) => seq('&', field('list', $.items)), items: ($) => ${LIST}, num: () => /[0-9]+/` };
			const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { ref: ($) => seq('&', field('list', ${list})) }`));
			hydrateSlotRefs(nodeMap);
			const types = printTypesInput(emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables } as never).types);
			const ref = types.slice(types.indexOf('export interface Ref {'));
			return ref.slice(0, ref.indexOf('\n}'));
		};

		it.each([
			['holds one item', "alias(edit(copy('items'), { 1: blank() }), $.items)", 'readonly [Word | Num]'],
			['holds fewer kinds', "alias(edit(copy('items'), { 'item:': $.word }), $.items)", 'NonEmptyArray<Word>']
		])('takes loosely what the copy holds where it %s', async (_label, list, type) => {
			const ref = await refTypes(list);
			expect(ref.slice(ref.indexOf('__looseHints__'), ref.indexOf('__slotHints__?: {'))).toContain(`readonly list: ${type};`);
		});

		it('reads what either copy holds where one slot holds two', async () => {
			const fewer = (name: string, item: string) => `alias(edit(copy('items', { name: '${name}' }), { 'item:': ${item} }), $.items)`;
			expect(await refTypes(`choice(${fewer('_items_word', '$.word')}, seq('!', ${fewer('_items_num', '$.num')}))`)).toContain('readonly list: () => NonEmptyArray<Word | Num>;');
		});

		it('narrows a read beside another slot, and leaves that one alone', async () => {
			const { rowOf, id, narrowed } = await readThrough(LIST, "edit(copy('items'), { 1: blank() })", "field('tail', $.num), ':', field('items', $.items)");
			expect(narrowed).toBe('{ readonly $type: TSKindId.Dyn; readonly items: () => readonly [T.Word | T.Num] }');
			expect(rowOf('dyn')?.narrowings).toEqual([['a dyn whose items is one word / num', [['items', [id('word'), id('num')].sort((a, b) => a - b), true, [], 1]]]]);
		});

		it('narrows it to the list, not to the items of the list, where the source may hold another node there', async () => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.dyn, $.ref)), dyn: ($) => seq('dyn', field('held', $.held)), ref: ($) => seq('&', field('type', $.dyn)), held: ($) => seq('(', field('content', choice($.items, $.led)), ')'), items: ($) => seq(${ITEM}, repeat(seq(',', ${ITEM})), optional(',')), led: ($) => seq('!', field('rest', $.num)), num: () => /[0-9]+/`
			};
			const raw = await evaluateTempGrammar(upstream, "rules: { ref: ($) => seq('&', field('type', edit(copy('dyn'), { 'held:': edit(copy('held'), { 'content:': $.items }) }))) }");
			const { nodeMap, generatedIdTables } = assemblePredicted(raw);
			hydrateSlotRefs(nodeMap);
			const row = compoundStructureRow(nodeMap.nodes.get('dyn') as never, nodeMap, collectKindEntries(nodeMap, generatedIdTables));
			expect(row?.narrowings).toEqual([['a dyn whose held is items', [['held', [nodeMap.nodes.get('items')!.kindId!], true]]]]);
		});
	});

	describe("where a merge shows the source's kind under another name", () => {
		const scoped = (qualifier: string, name: string) => `seq(field('qualifier', ${qualifier}), '::', field('name', ${name}))`;
		const mergedWith = async (held: string) => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.scoped, $.scoped_type, $.holder)), scoped: ($) => ${scoped('choice($.word, $.scoped)', "choice($.word, alias('default', $.word))")}, scoped_type: ($) => ${scoped('choice($.word, $.scoped)', '$.type_word')}, holder: ($) => seq('h', $.scoped), type_word: () => /[A-Z][a-z]*/`
			};
			const raw = await evaluateTempGrammar(upstream, `rules: { holder: ($) => seq('h', field('name', ${held})) }`, { bindings: "edits: { scoped: { '.': merge('path', ['scoped', 'scoped_type']) } }" });
			const { nodeMap, generatedIdTables } = assemblePredicted(raw);
			hydrateSlotRefs(nodeMap);
			return { nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables) };
		};
		const plain = (qualifier: string) => `replace(replace(copy('scoped'), 'qualifier:', ${qualifier}), 'name:', $.word)`;
		const foldedNames = (nodeMap: NodeMap) => nodeMap.nodes.get('path')!.foldedKinds?.map((kind) => kind.kind);

		it("folds into the merge's display, and its place holds its source where it admits as much", async () => {
			const { nodeMap, kindEntries } = await mergedWith(plain("choice($.word, copy('scoped'))"));
			const [path, source, copy] = ['path', 'scoped', '_scoped_holder'].map((kind) => nodeMap.nodes.get(kind)!);
			expect(foldedNames(nodeMap)).toEqual(['scoped', 'scoped_type', '_scoped_holder']);
			expect([copy!.foldedInto, copy!.foldedCopyOf, copy!.foldsWhole, copy!.userFacing, copy!.irKey]).toEqual([path, source, true, false, undefined]);
			expect(heldBy(nodeMap, 'holder', 'name')).toEqual([['path', 'scoped']]);
			expect(heldBy(nodeMap, '_scoped_holder', 'qualifier')).toContainEqual(['path', 'scoped']);
			expect([...foldNarrowingsOf(nodeMap, kindEntries).keys()].map((kind) => kind.kind)).not.toContain('_scoped_holder');
		});

		it("folds into the merge's display by itself where it narrows its source, with no type of its own", async () => {
			const { nodeMap, kindEntries } = await mergedWith(plain('$.word'));
			expect(foldedNames(nodeMap)).toEqual(['scoped', 'scoped_type', '_scoped_holder']);
			expect(heldBy(nodeMap, 'holder', 'name')).toEqual([['path', '_scoped_holder']]);
			const narrowing = foldNarrowingsOf(nodeMap, kindEntries);
			const copy = nodeMap.nodes.get('_scoped_holder')!;
			expect(printTypeExpression(foldMemberType(copy, nodeMap, kindEntries, narrowing, 'T.'))).toMatch(/^\{ readonly \$type: .*; readonly qualifier: \(\) => T\.Word; readonly name: \(\) => T\.Word \}$/);
			expect(compoundStructureRow(nodeMap.nodes.get('holder') as never, nodeMap, kindEntries)?.folds).toEqual([[expect.any(String), 'holder.name', nodeMap.nodes.get('path')!.kindId, ['a path whose qualifier is word and whose name is word']]]);
		});

		it('is refused where it admits a kind its source does not, though another kind of the merge does', async () => {
			await expect(mergedWith(plain('$.word').replace("'name:', $.word", "'name:', $.type_word"))).rejects.toThrow(
				/shown-copy-not-narrowing: _scoped_holder is shown as path but does not narrow it: name admits type_word, which the source slot does not/
			);
		});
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

		it.each([
			['the copy held to one item first', ['_one', '_any']],
			['the copy that lists any number first', ['_any', '_one']]
		])('reads the items of two copies of one list as any number, %s', async (_label, arms) => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.dyn, $.ref)), dyn: ($) => seq('dyn', field('list', $.items)), ref: ($) => seq('&', field('list', $.items)), items: ($) => seq(field('item', choice($.word, $.num)), repeat(seq('+', field('item', choice($.word, $.num))))), num: () => /[0-9]+/`
			};
			const copies = "_one: ($) => edit(copy($.items, { name: '_one' }), { 1: blank(), 'item:': $.word }), _any: ($) => edit(copy($.items, { name: '_any' }), { 'item:': $.word })";
			const { nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { ${copies}, ref: ($) => seq('&', field('list', choice(${arms.map((arm) => `alias($.${arm}, $.items)`).join(', ')}))) }`));
			hydrateSlotRefs(nodeMap);
			const slotOf = (kind: string, name: string) => storageNodeOf(nodeMap.nodes.get(kind)!).slots.find((slot) => slot.name === name)!;
			const { values } = heldSlotOf(slotOf('ref', 'list'), slotOf('items', 'item'), nodeMap);
			expect(values.map(({ multiplicity, minimum, maximum }) => [multiplicity, minimum, maximum])).toEqual([['nonEmptyArray', undefined, undefined]]);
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
			expect(keys).toContain('{ readonly $type: TSKindId.DottedName; readonly __slotHints__?: DottedName["__slotHints__"]; readonly __draftSlots__?: DottedName["__draftSlots__"]; readonly qualifier: () => Word }');
			expect(foldMemberType(copy, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), '')).toEqual(
				objectType([
					{ name: '$type', readonly: true, type: qualifiedIdentifier('TSKindId', 'DottedName') },
					...['__slotHints__', '__draftSlots__'].map((name) => ({ name, readonly: true, optional: true, type: lookupType(typeIdentifier('DottedName'), literalType(name)) })),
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

describe('a copy of a visible choice, always shown as its source', () => {
	const UPSTREAM = {
		extras: '/\\s/',
		supertypes: '$.expression, $.primary',
		rules: [
			'source: ($) => repeat(choice($.type, $.union))',
			'type: ($) => choice($.expression, $.generic, $.splat)',
			'expression: ($) => choice($.primary, $.negated, $.grouped)',
			'primary: ($) => choice($.word, $.num)',
			"negated: ($) => seq('!', $.primary)",
			"grouped: ($) => seq('(', $.expression, ')')",
			"generic: ($) => seq($.word, '[', $.type, ']')",
			"splat: ($) => seq('*', $.type)",
			"union: ($) => seq('|', field('member', $.type), ';')",
			'num: () => /[0-9]+/'
		].join(', ')
	};

	it('narrows its source, whose slot holds no more for it', async () => {
		const member = "replace(copy('type', { name: '_member' }), '.', choice($.primary, $.generic))";
		const annotation = "choice(edit(copy('expression', { name: '_annotation' }), { '.': narrow.except(match('negated')) }), ...original.members.slice(1))";
		const bindings = `rules: { type: ($, original) => ${annotation}, _member: ($) => ${member}, union: ($) => seq('|', field('member', alias($._member, $.type)), ';') }`;
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar(UPSTREAM, '', { bindings }));
		const [source, copy] = [nodeMap.nodes.get('type')!, nodeMap.nodes.get('_member')!];
		expect(copy.foldedInto).toBe(source);
		expect(valueKinds(source, 'content')).toEqual(['_annotation', 'generic', 'splat']);
		expect(valueKinds(copy, 'content')).toEqual(['generic', 'primary']);
	});
});

describe('the copies the grammars show as their source', () => {
	it(
		"folds go's embedded pointer copy into pointer_type, and the field holds pointer_type by the copy",
		async () => {
			const { nodeMap } = await emitReadyModel('go');
			const pointer = nodeMap.nodes.get('pointer_type')!;
			expect(pointer.foldedKinds?.map((kind) => kind.kind)).toEqual(['pointer_type', '_pointer_type_field_declaration_embedded']);
			const copy = nodeMap.nodes.get('_pointer_type_field_declaration_embedded')!;
			expect([copy.foldedInto, copy.irKey]).toEqual([pointer, undefined]);
			expect(heldBy(nodeMap, 'field_declaration_embedded', 'type')).toEqual([
				['pointer_type', '_pointer_type_field_declaration_embedded'],
				['identifier', undefined],
				['qualified_type', undefined],
				['generic_type', undefined],
				['primitive_type', undefined]
			]);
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
			expect([...nodeMap.nodes.values()].filter((node) => node.foldedKinds?.includes(node) === true).map((node) => node.kind).sort()).toEqual(['_automatic_semicolon', 'call_signature', 'formal_parameters', 'formal_parameters_elements', 'interface_declaration', 'pair', 'required_parameter']);
			for (const named of ['setter_parameters', 'object_properties', 'object_pattern_properties']) {
				expect(nodeMap.nodes.get(named), named).toBeDefined();
				expect(nodeMap.nodes.get(named)!.foldedInto, named).toBeUndefined();
			}
		},
		FULL_PIPELINE_TIMEOUT
	);
});
