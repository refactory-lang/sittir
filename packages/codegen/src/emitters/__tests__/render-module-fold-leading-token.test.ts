import { describe, expect, it } from 'vitest';
import { NO_JOINS } from '@sittir/model/join-seams';
import { slot } from '@sittir/model/render-body';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { resolveRenderRules, whitespaceTextOf } from '../../compiler/model/render-rules.ts';
import { computeNodeSCC } from '../../compiler/scc.ts';
import { emitRenderModule } from '../render-module.ts';
import { runTemplateEmitter, stampStaticSpacing } from '../templates.ts';
import { emittedTemplates } from './support/emitted-templates.ts';
import { nodeRsText } from './node-rs-text.ts';

const listOf = (item: string): string => `seq(field('item', $.${item}), repeat1(seq('|', field('item', $.${item}))))`;
const barredOf = (item: string, closing = ''): string => `seq('|', field('item', $.${item}), repeat(seq('|', field('item', $.${item})))${closing})`;
const WORD = 'word: () => /[a-z]+/';
const BY_LIST = ['union_list', 'union_prefix'];
const BY_PREFIX = ['union_prefix', 'union_list'];

const VARIANTS = ['list', 'prefix', 'digits'];
const DIGIT = 'digit: () => /[0-9]+/';

async function fold(forms: readonly string[], merged: readonly string[], items: readonly string[] = [WORD], supertypes?: string) {
	const raw = await evaluateTempGrammar(
		{ extras: '/\\s/', rules: ['source: ($) => repeat($.union)', `union: ($) => choice(${forms.join(', ')})`, ...items].join(', '), ...(supertypes === undefined ? {} : { supertypes }) },
		`edits: { union: { ${forms.map((_, at) => `${at}: variant('${VARIANTS[at]}'${at === 0 ? ', { default: true }' : ''})`).join(', ')} } }`,
		{ bindings: `edits: { ${merged[0]}: { '.': merge('or_union', [${merged.map((kind) => `'${kind}'`).join(', ')}]) } }` }
	);
	return { raw, assembled: () => assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw))) };
}

async function emitted(merged: readonly string[]) {
	const { raw, assembled } = await fold([listOf('word'), barredOf('word')], merged);
	const { nodeMap, generatedIdTables } = assembled();
	nodeMap.scc = computeNodeSCC(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const renderRules = resolveRenderRules({ nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) }, (spaced) =>
		stampStaticSpacing(nodeMap, 'demo', spaced, kindEntries, NO_JOINS)
	).seamed;
	const { droppedTokens } = runTemplateEmitter({ grammar: 'demo', nodeMap, kindEntries, renderRules, joins: NO_JOINS });
	const rs = await nodeRsText(emitRenderModule('rust', emittedTemplates({ or_union: slot('item') }), nodeMap, generatedIdTables, { joins: NO_JOINS }));
	const fn = rs.slice(rs.indexOf('fn render_or_union<'));
	return {
		dropped: droppedTokens.flatMap(({ tokens, misplaced }) => [...tokens, ...(misplaced ?? []).map(({ token }) => token)]),
		listView: fn.slice(fn.indexOf('let item = ListView {'), fn.indexOf('    };'))
	};
}

describe('a fold whose forms differ by a leading token', () => {
	it.each([
		['the list form', BY_LIST],
		['the leading-token form', BY_PREFIX]
	])('writes the token before one item always, and before more where the node carries it, displayed as %s, and drops no token', async (_, merged) => {
		const { dropped, listView } = await emitted(merged);
		expect(listView).toContain(
			'leading: if ::sittir_core::view::SlotItems::count(&node.item()) == 1 { ::sittir_core::view::Leading::OpensItems } else { ::sittir_core::view::Leading::OpensItems.if_asked(node.delimiter()) },'
		);
		expect(dropped).not.toContain('|');
	});

	it.each([
		['the list form', BY_LIST],
		['the leading-token form', BY_PREFIX]
	])('is a list of one item or more whose leading delimiter is an option, displayed as %s', async (_, merged) => {
		const { assembled } = await fold([listOf('word'), barredOf('word')], merged);
		const display = assembled().nodeMap.nodes.get('or_union');
		expect(display).toMatchObject({ modelType: 'list', leadingDelimiter: 'optional', trailingDelimiter: 'none', singleElementNeedsLeading: true, minimum: 1 });
	});

	it('is refused when the list is only a part of its forms, since only a list kind carries an optional delimiter', async () => {
		const { assembled } = await fold([`seq('(', ${listOf('word')}, ')')`, `seq('(', ${barredOf('word')}, ')')`], BY_LIST);
		expect(assembled).toThrow("merge-shape-differs: merge 'or_union': 'union_list' and 'union_prefix' lead a list with its separator differently");
	});

	it('is refused when its forms also differ by a trailing token', async () => {
		const { assembled } = await fold([listOf('word'), barredOf('word', ", '|'")], BY_LIST);
		expect(assembled).toThrow("merge-shape-differs: merge 'or_union': 'union_list' and 'union_prefix' have different templates");
	});

	it('is taken when its forms hold the same kinds, one naming them and the other their supertype', async () => {
		const both = "choice($.word, $.digit)";
		const { assembled } = await fold([`seq(field('item', ${both}), repeat1(seq('|', field('item', ${both}))))`, barredOf('_token')], BY_LIST, [WORD, 'digit: () => /[0-9]+/', '_token: ($) => choice($.word, $.digit)'], '$._token');
		expect(assembled).not.toThrow();
	});

	it('is refused when its forms hold different kinds, which neither form writes the other way', async () => {
		const { assembled } = await fold([listOf('word'), barredOf('digit')], BY_LIST, [WORD, DIGIT]);
		expect(assembled).toThrow("merge-shape-differs: merge 'or_union': 'union_list' and 'union_prefix' lead a list with its separator differently");
	});

	it('is refused when two of its forms differ so, though each agrees with the first', async () => {
		const { assembled } = await fold([listOf('word'), barredOf('word'), listOf('digit')], ['union_list', 'union_prefix', 'union_digits'], [WORD, DIGIT]);
		expect(assembled).toThrow("merge-shape-differs: merge 'or_union': 'union_prefix' and 'union_digits' lead a list with its separator differently");
	});

	it('is refused when its forms differ so in two lists, since a node carries one delimiter option', async () => {
		const rest = (lead: string, repeat: string) => `${lead}field('rest', $.word), ${repeat}(seq(',', field('rest', $.word)))`;
		const forms = [`seq(${listOf('word')}, ';', ${rest('', 'repeat1')})`, `seq(${barredOf('word')}, ';', ${rest("',', ", 'repeat')})`];
		const { assembled } = await fold(forms, BY_LIST);
		expect(assembled).toThrow("merge-shape-differs: merge 'or_union': 'union_list' and 'union_prefix' lead a list with its separator differently");
	});

	it('is refused when the list is a slot its forms name twice, whose own kinds the slot does not hold apart', async () => {
		const forms = [`choice(seq('a', ${listOf('word')}), seq('b', ${listOf('digit')}))`, `choice(seq('a', ${barredOf('digit')}), seq('b', ${listOf('word')}))`];
		const { assembled } = await fold(forms, BY_LIST, [WORD, DIGIT]);
		expect(assembled).toThrow("merge-shape-differs: merge 'or_union': 'union_list' and 'union_prefix' lead a list with its separator differently");
	});
});
