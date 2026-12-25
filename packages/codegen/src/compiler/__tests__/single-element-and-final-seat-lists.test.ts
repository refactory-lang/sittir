import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { finalSeatOf } from '../../emitters/shared.ts';
import { builtTypeSurfaceOf, listStructureRow, separatedListSurface } from '../../emitters/factories.ts';
import { collectKindEntries } from '../model/kind-discriminant.ts';
import { emitRenderModule } from '../../emitters/render-module.ts';
import { emittedTemplates } from '../../emitters/__tests__/support/emitted-templates.ts';
import { slot } from '@sittir/model/render-body';
import { computeNodeSCC } from '../scc.ts';
import { wrapperChainsOf } from '../model/wrapper-chain.ts';
import { NO_JOINS } from '@sittir/model/join-seams';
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
import { nodeRsText } from '../../emitters/__tests__/node-rs-text.ts';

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

const kindsOf = (slot: AssembledNonterminal): string[] => slot.values.flatMap((v) => (isNodeRef(v) ? [storageKindOfRef(v.node) ?? '?'] : []));
const listOf = (nodeMap: NodeMap, kind: string): AssembledList => {
	const node = storageNodeOf(nodeMap.nodes.get(kind)!);
	expect(node).toBeInstanceOf(AssembledList);
	return node as AssembledList;
};
const annotated = (rule: unknown): boolean => JSON.stringify(rule).includes('"variantOf"');
const trailingOf = async (nodeMap: NodeMap, generatedIdTables: GeneratedIdTables, kind: string): Promise<string> => {
	nodeMap.scc = computeNodeSCC(nodeMap);
	const body = slot(canonicalSeparatedListField(listOf(nodeMap, kind)).name);
	const rs = await nodeRsText(emitRenderModule('rust', emittedTemplates({ [kind]: body }), nodeMap, generatedIdTables, { joins: NO_JOINS }));
	const fn = rs.slice(rs.indexOf(`fn render_${kind}<`));
	const at = fn.indexOf('trailing:');
	return fn.slice(at, fn.indexOf('\n', at));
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

	it('types the builder elements as pairs, then a last pair or rest, so a rest before a pair or a second rest is refused', () => {
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const surface = separatedListSurface(nodeMap.nodes.get('mapping_elements') as AssembledList, nodeMap, kindEntries);
		expect(surface.elementsType).toMatch(/^\[\.\.\.Admit<T\.Pair>\[\], Admit<T\.(Pair \| T\.Rest|Rest \| T\.Pair)>\]$/);
	});

	it('declares the same positions in the rows both builders take', () => {
		const { buildArgs, looseArgs } = builtTypeSurfaceOf(nodeMap.nodes.get('mapping_elements')!, nodeMap, collectKindEntries(nodeMap, generatedIdTables))!;
		const kindsAt = (type: string) => type.match(/T\.(Pair|Rest)\b/g)!.sort();
		for (const row of [buildArgs, looseArgs]) {
			const forms = [...row.matchAll(/\[\.\.\.([^[\]]*)\[\], ([^[\]]*)\]/g)].map(([, rest, last]) => [kindsAt(rest!), kindsAt(last!)]);
			expect(forms.length).toBe(row.match(/elements: /g)!.length);
			for (const form of forms) expect(form).toEqual([['T.Pair'], ['T.Pair', 'T.Rest']]);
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

	it('enrich keeps the choice of the list and its lone element as written', () => {
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		const body = raw.rules.tuple_elements as { type: string; members: { type: string; name?: string }[] };
		expect(body.type).toBe('CHOICE');
		expect(body.members.map((m) => m.type)).toEqual(['SEQ', 'SYMBOL']);
		expect(annotated(body)).toBe(false);
	});

	it('assembles one terminated list kind whose lone element spells no separator', () => {
		const list = listOf(nodeMap, 'tuple_elements');
		expect([...list.elementKinds].sort()).toEqual(['rest', 'word']);
		expect(list.terminatedSeparator).toBe(true);
		expect(list.singleElementNeedsTrailing).toBe(true);
		expect(list.singleElementNoTrailingKinds).toEqual(['rest']);
	});

	it('renders one element with its separator unless that element is of the lone kind', async () => {
		const rest = nodeMap.nodes.get('rest')!.kindId!;
		expect(await trailingOf(nodeMap, generatedIdTables, 'tuple_elements')).toMatch(
			new RegExp(
				`^trailing: if ::sittir_core::view::SlotItems::count\\(&node\\.(\\w+)\\(\\)\\) == 1 && !::sittir_core::view::KindTest::kind_in\\(&::sittir_core::view::SlotItems::item\\(&node\\.\\1\\(\\), 0\\), &\\*w, &\\[::sittir_core::types::KindId\\(${rest}\\)\\]\\) \\{ ::sittir_core::view::Trailing::Always \\} else \\{ ::sittir_core::view::Trailing::of\\(node\\.delimiter\\(\\)\\) \\},$`
			)
		);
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
		expect(await trailingOf(plain.nodeMap, plain.generatedIdTables, 'tuple_elements')).toMatch(/^trailing: if ::sittir_core::view::SlotItems::count\(&node\.\w+\(\)\) == 1 \{ ::sittir_core::view::Trailing::Always \} else \{ ::sittir_core::view::Trailing::of\(node\.delimiter\(\)\) \},$/);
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
