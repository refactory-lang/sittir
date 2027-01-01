import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { finalSeatOf } from '../../emitters/shared.ts';
import { builtTypeSurfaceOf, listStructureRow, separatedListSurface } from '../../emitters/factories.ts';
import { collectKindEntries } from '../model/kind-discriminant.ts';
import { emitRenderModule } from '../../emitters/render-module.ts';
import { emittedTemplates } from '../../emitters/__tests__/support/emitted-templates.ts';
import { slot } from '@semmetree/model/render-body';
import { computeNodeSCC } from '../scc.ts';
import { wrapperChainsOf } from '../model/wrapper-chain.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';
import type { GeneratedIdTables } from '../../dsl/symbol-table.ts';
import { AssembledList, canonicalSeparatedListField, isNodeRef, isNonEmpty, storageKindOfRef, storageNodeOf, type AssembledNonterminal } from '../model/node-map.ts';
import type { NodeMap } from '../types.ts';
import type { RawGrammar } from '../types.ts';
import type { ProjectedGrammar } from '../../dsl/verbs/effects.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { readBindings, resolveModifiers, resolveRoutes } from '../../bindings/index.ts';
import { slotModelOf } from '../../bindings/input.ts';
import { modifierPlansOf } from '../../emitters/overlays/portable/modifiers.ts';
import { EMPTY_VOCABULARY, modifierVocabulary } from '../../__tests__/helpers/vocabulary.ts';
import type { RenderListInput } from '../../emitters/inputs/render-module.ts';
import { listViewOf } from '../../emitters/__tests__/render-functions.ts';

const MAPPING = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.mapping)',
		"mapping: ($) => seq('{', optional($.mapping_elements), '}')",
		"mapping_elements: ($) => seq(repeat(seq($.pair, ',')), choice($.pair, $.rest), optional(','))",
		"pair: ($) => seq($.word, ':', $.word)",
		"rest: ($) => seq('**', $.word)",
		'word: () => /[a-z]+/'
	].join(', ')
};

const TUPLE = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.tuple)',
		"tuple: ($) => seq('(', optional($.tuple_elements), ')')",
		"tuple_elements: ($) => choice(seq(seq($._pat, ','), repeat(seq($._pat, ',')), optional($._pat)), $.rest)",
		'_pat: ($) => choice($.word, $.rest)',
		"rest: () => '..'",
		'word: () => /[a-z]+/'
	].join(', ')
};

const BLOCK = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.block)',
		"block: ($) => seq('{', optional($.statement_list), '}')",
		"statement_list: ($) => choice(seq($.statement, repeat(seq(choice(/\\n+/, ';'), $.statement)), optional(seq(choice(/\\n+/, ';'), optional($.label)))), $.label)",
		"statement: ($) => seq($.word, '++')",
		"label: ($) => seq($.word, ':')",
		'word: () => /[a-z]+/'
	].join(', ')
};

const kindsOf = (slot: AssembledNonterminal): string[] => slot.values.flatMap((v) => (isNodeRef(v) ? [storageKindOfRef(v.node) ?? '?'] : []));
const listOf = (nodeMap: NodeMap, kind: string): AssembledList => {
	const node = storageNodeOf(nodeMap.nodes.get(kind)!);
	expect(node).toBeInstanceOf(AssembledList);
	return node as AssembledList;
};
const annotated = (rule: unknown): boolean => JSON.stringify(rule).includes('"variantOf"');
const trailingOf = (nodeMap: NodeMap, generatedIdTables: GeneratedIdTables, kind: string): RenderListInput['trailing'] => {
	nodeMap.scc = computeNodeSCC(nodeMap);
	const body = slot(canonicalSeparatedListField(listOf(nodeMap, kind)).name);
	return listViewOf(emitRenderModule('rust', emittedTemplates({ [kind]: body }), nodeMap, generatedIdTables, { joins: NO_JOINS }), `render_${kind}`).trailing;
};

describe('a separated list whose last position takes a kind of its own', () => {
	let raw: ProjectedGrammar<RawGrammar>;
	let nodeMap: NodeMap;
	let generatedIdTables: GeneratedIdTables;

	beforeAll(async () => {
		raw = await evaluateTempGrammar(MAPPING, '');
		({ nodeMap, generatedIdTables } = assemblePredicted(raw));
	}, 120_000);

	it('enrich keeps the list body as written', () => {
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect(annotated(raw.rules.mapping_elements)).toBe(false);
	});

	it('assembles one list kind holding every element kind', () => {
		const list = listOf(nodeMap, 'mapping_elements');
		expect([...list.elementKinds].sort()).toEqual(['pair', 'rest']);
		expect(list.nonEmpty).toBe(true);
		expect(list.trailingDelimiter).toBe('optional');
		expect(list.separator).toBe(',');
	});

	it('gives the element slot a final seat: the last element takes the added kind, every other one the repeated kind', () => {
		const seat = finalSeatOf(canonicalSeparatedListField(listOf(nodeMap, 'mapping_elements')))!;
		expect(seat).toBeDefined();
		expect(kindsOf(seat.rest)).toEqual(['pair']);
		expect(kindsOf(seat.last).sort()).toEqual(['pair', 'rest']);
	});

	it('is never empty, since its last position always holds an element, so an optional slot reads its items through it', () => {
		const slot = canonicalSeparatedListField(listOf(nodeMap, 'mapping_elements'));
		expect(isNonEmpty(slot)).toBe(true);
		expect(isNonEmpty(finalSeatOf(slot)!.rest)).toBe(false);
		expect(wrapperChainsOf(nodeMap).filter(({ holder }) => holder === 'mapping').map(({ wrappers }) => wrappers)).toEqual([['mapping_elements']]);
	});

	it('the list element values every reader takes carry the same final seat', () => {
		const list = listOf(nodeMap, 'mapping_elements');
		const values = (final: boolean) => list.elements.filter((v) => (v.final === true) === final).map((v) => (isNodeRef(v) ? storageKindOfRef(v.node) : undefined));
		expect(values(false)).toEqual(['pair']);
		expect(values(true).sort()).toEqual(['pair', 'rest']);
	});

	it('types the builder elements as pairs alone, or pairs then a last pair or rest, so a rest before a pair or a second rest is refused', () => {
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const surface = separatedListSurface(nodeMap.nodes.get('mapping_elements') as AssembledList, nodeMap, kindEntries);
		expect(surface.elementsType).toMatch(/^\[Admit<T\.Pair>, \.\.\.Admit<T\.Pair>\[\]\] \| \[\.\.\.Admit<T\.Pair>\[\], Admit<T\.(Pair \| T\.Rest|Rest \| T\.Pair)>\]$/);
	});

	it('takes the same lists in the rows of both builders: one pair or more, or pairs before a last pair or rest', () => {
		const { buildArgs, looseArgs } = builtTypeSurfaceOf(nodeMap.nodes.get('mapping_elements')!, nodeMap, collectKindEntries(nodeMap, generatedIdTables))!;
		for (const row of [buildArgs, looseArgs]) {
			const lists = [...row.matchAll(/\[\(([^()]*)\), \.\.\.\([^()]*\)\[\]\] \| \[\.\.\.\(([^()]*)\)\[\], \(([^()]*)\)\]/g)].map(([, ...elements]) => elements.map((element) => element!.match(/^(?:Admit|LooseValue)<([^,>]*)/)?.[1]!.match(/T\.(Pair|Rest)\b/g)));
			expect(lists.length).toBe(row.match(/elements: /g)!.length);
			for (const list of lists) expect(list.map((kinds) => [...kinds!].sort())).toEqual([['T.Pair'], ['T.Pair'], ['T.Pair', 'T.Rest']]);
		}
	});

	it('rows the list for the run-time check: every element but the last a pair, the last a pair or rest', () => {
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const id = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;
		const row = listStructureRow(nodeMap.nodes.get('mapping_elements') as AssembledList, nodeMap, kindEntries)!;
		expect(row.final?.map(([, label, rest, last]) => [label, rest, [...last].sort()])).toEqual([['mapping_elements.elements', [id('pair')], [id('pair'), id('rest')].sort()]]);
	});
});

describe('a terminated list beside a lone element written without its separator', () => {
	let raw: ProjectedGrammar<RawGrammar>;
	let nodeMap: NodeMap;
	let generatedIdTables: GeneratedIdTables;

	beforeAll(async () => {
		raw = await evaluateTempGrammar(TUPLE, '');
		({ nodeMap, generatedIdTables } = assemblePredicted(raw));
	}, 120_000);

	it('enrich keeps the choice of the list and its lone element as written, and labels the lone element as the others', () => {
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		const body = raw.rules.tuple_elements as { type: string; members: { type: string; name?: string }[] };
		expect(body.type).toBe('CHOICE');
		expect(body.members).toMatchObject([{ type: 'SEQ' }, { type: 'FIELD', name: 'item', content: { type: 'SYMBOL', name: 'rest' } }]);
		expect(annotated(body)).toBe(false);
	});

	it('assembles one terminated list kind whose lone element spells no separator', () => {
		const list = listOf(nodeMap, 'tuple_elements');
		expect([...list.elementKinds].sort()).toEqual(['rest', 'word']);
		expect(list.terminatedSeparator).toBe(true);
		expect(list.singleElementNeedsTrailing).toBe(true);
		expect(list.singleElementNoTrailingKinds).toEqual(['rest']);
	});

	it('renders one element with its separator unless that element is of the lone kind', () => {
		const rest = nodeMap.nodes.get('rest')!.kindId!;
		expect(trailingOf(nodeMap, generatedIdTables, 'tuple_elements')).toEqual({ mode: 'optional', singleElement: { exceptKindIds: [rest] } });
	});

	it('binds the trailing-comma modifier as a separator written after one lone element or after two elements', async () => {
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		expect(model.get('tuple_elements')?.list).toMatchObject({ singleElementNeedsTrailing: true, singleElementNoTrailingKinds: ['rest'] });
		const bindings = resolveModifiers(await readBindings('(tuple_elements "," @trailingComma .) @pattern.expression.collection.tuple'), modifierVocabulary('trailingComma'), model);
		const route = resolveRoutes({ grammar: 'g', bindings, model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY })
			.slots.get('tuple_elements')
			?.find((r) => r.name === 'trailingComma');
		const ITEMS = { slots: { 1: 0 } };
		const id = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;
		const plans = modifierPlansOf({ kind: 'tuple_elements', slots: [route!], claimModifiers: [], subjectOf: () => ITEMS, presenceOf: () => undefined, typesOf: (kind) => [id(kind)] });
		expect(plans.get('trailingComma')).toEqual({
			op: 'and',
			of: [
				{ op: 'delimiter', delimiter: 2 },
				{ op: 'or', of: [{ op: 'count', min: 2, ...ITEMS }, { op: 'is', types: [id('rest')], ...ITEMS }] }
			]
		});
	});

	it('a terminated list on its own has no lone kind', async () => {
		const rules = TUPLE.rules.replace("choice(seq(seq($._pat, ','), repeat(seq($._pat, ',')), optional($._pat)), $.rest)", "seq(seq($._pat, ','), repeat(seq($._pat, ',')), optional($._pat))");
		expect(rules).not.toBe(TUPLE.rules);
		const plain = assemblePredicted(await evaluateTempGrammar({ ...TUPLE, rules }, ''));
		expect(listOf(plain.nodeMap, 'tuple_elements').singleElementNoTrailingKinds).toEqual([]);
		expect(trailingOf(plain.nodeMap, plain.generatedIdTables, 'tuple_elements')).toEqual({ mode: 'optional', singleElement: { exceptKindIds: [] } });
	}, 120_000);
});

describe('such lists with their elements in a field, and the added kind shown under a name of its own', () => {
	const swapped = (grammar: typeof MAPPING, ...swaps: readonly (readonly [string, string])[]) => {
		const rules = swaps.reduce((text, [from, to]) => {
			expect(text).toContain(from);
			return text.replaceAll(from, to);
		}, grammar.rules);
		return { ...grammar, rules };
	};
	const NAMED = ["rest: ($) => seq('**', $.word)", "rest_form: ($) => seq('**', $.word)"] as const;

	it.each([
		['a field around each position', [["seq($.pair, ',')", "seq(field('item', $.pair), ',')"], ['choice($.pair, $.rest)', "field('item', choice($.pair, $.rest))"]]],
		['a visible rule under an alias', [['choice($.pair, $.rest)', 'choice($.pair, alias($.rest_form, $.rest))'], NAMED]],
		[
			'both, and the repeated kind a hidden rule under an alias',
			[
				["seq($.pair, ',')", "seq(field('item', alias($._pair, $.pair)), ',')"],
				['choice($.pair, $.rest)', "field('item', choice(alias($._pair, $.pair), alias($.rest_form, $.rest)))"],
				['pair: ($) =>', '_pair: ($) =>'],
				NAMED
			]
		]
	] as const)('a last position that adds a kind, with %s', async (_, swaps) => {
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar(swapped(MAPPING, ...swaps), ''));
		const seat = finalSeatOf(canonicalSeparatedListField(listOf(nodeMap, 'mapping_elements')))!;
		expect(seat).toBeDefined();
		expect(kindsOf(seat.last).filter((kind) => !kindsOf(seat.rest).includes(kind))).toEqual(['rest']);
	});

	it('a terminated list beside a lone element, with a field around each and the lone kind under an alias', async () => {
		const { nodeMap } = assemblePredicted(
			await evaluateTempGrammar(
				swapped(
					TUPLE,
					["seq(seq($._pat, ','), repeat(seq($._pat, ',')), optional($._pat)), $.rest)", "seq(seq(field('item', $._pat), ','), repeat(seq(field('item', $._pat), ',')), optional(field('item', $._pat))), field('item', alias($.rest_form, $.rest)))"],
					['choice($.word, $.rest)', 'choice($.word, alias($.rest_form, $.rest))'],
					["rest: () => '..'", "rest_form: () => '..'"]
				),
				''
			)
		);
		expect(listOf(nodeMap, 'tuple_elements').singleElementNoTrailingKinds).toEqual(['rest']);
	});
});

describe('a separated list written with its last element after the repeated ones', () => {
	it('assembles as one never-empty list whose last position is no place of its own', async () => {
		const rules = [
			'source: ($) => repeat($.mapping)',
			"mapping: ($) => seq('{', optional($.mapping_elements), '}')",
			"mapping_elements: ($) => seq(repeat(seq($.pair, ',')), $.pair, optional(','))",
			"pair: ($) => seq($.word, ':', $.word)",
			'word: () => /[a-z]+/'
		].join(', ');
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar({ extras: '/\\s/', rules }, ''));
		const list = listOf(nodeMap, 'mapping_elements');
		expect([...list.elementKinds]).toEqual(['pair']);
		expect(list.nonEmpty).toBe(true);
		expect(list.separator).toBe(',');
		expect(list.trailingDelimiter).toBe('optional');
		expect(finalSeatOf(canonicalSeparatedListField(list))).toBeUndefined();
	}, 120_000);
});

describe('a separated list whose last separator may bring one element of a kind of its own, beside that kind alone', () => {
	let raw: ProjectedGrammar<RawGrammar>;
	let nodeMap: NodeMap;
	let generatedIdTables: GeneratedIdTables;

	beforeAll(async () => {
		raw = await evaluateTempGrammar(BLOCK, '');
		({ nodeMap, generatedIdTables } = assemblePredicted(raw));
	}, 120_000);

	it('enrich keeps the choice as written and hoists nothing out of it', () => {
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect((raw.rules.statement_list as { type: string }).type).toBe('CHOICE');
		expect(annotated(raw.rules.statement_list)).toBe(false);
		expect(Object.keys(raw.rules).filter((name) => /statement_list./.test(name))).toEqual(['statement_list_text']);
	});

	it('assembles one never-empty list kind, whose last element alone may be of the added kind', () => {
		const list = listOf(nodeMap, 'statement_list');
		expect([...list.elementKinds].sort()).toEqual(['label', 'statement']);
		expect(list.nonEmpty).toBe(true);
		expect(list.terminatedSeparator).toBe(false);
		expect(list.trailingDelimiter).toBe('optional');
		expect(list.lastElementNoTrailingKinds).toEqual(['label']);
		const seat = finalSeatOf(canonicalSeparatedListField(list))!;
		expect(kindsOf(seat.rest)).toEqual(['statement']);
		expect(kindsOf(seat.last).sort()).toEqual(['label', 'statement']);
	});

	it('reads its items through the kind that holds it', () => {
		expect(wrapperChainsOf(nodeMap).filter(({ holder }) => holder === 'block').map(({ wrappers }) => wrappers)).toEqual([['statement_list']]);
	});

	it('writes no separator after a last element of the added kind', () => {
		expect(trailingOf(nodeMap, generatedIdTables, 'statement_list')).toEqual({ mode: 'optional', exceptLastKindIds: [nodeMap.nodes.get('label')!.kindId!] });
	});

	it('takes a never-empty list of the repeated kind from either end, or one whose last element may be of either kind', () => {
		const surface = separatedListSurface(listOf(nodeMap, 'statement_list'), nodeMap, collectKindEntries(nodeMap, generatedIdTables));
		expect(surface.itemsType).toMatch(/^\[Admit<T\.Statement>, \.\.\.Admit<T\.Statement>\[\]\] \| \[\.\.\.Admit<T\.Statement>\[\], Admit<T\.(Statement \| T\.Label|Label \| T\.Statement)>\]$/);
	});
});
