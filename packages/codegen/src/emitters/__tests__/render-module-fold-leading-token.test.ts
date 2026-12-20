import { describe, expect, it } from 'vitest';
import { NO_JOINS } from '@sittir/model/join-seams';
import { slot } from '@sittir/model/render-body';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { computeNodeSCC } from '../../compiler/scc.ts';
import { emitRenderModule } from '../render-module.ts';
import { emittedTemplates } from './support/emitted-templates.ts';

async function foldListView(): Promise<string> {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat($.union)',
				"union: ($) => choice(seq(field('item', $.word), repeat1(seq('|', field('item', $.word)))), seq('|', field('item', $.word), repeat(seq('|', field('item', $.word)))))",
				'word: () => /[a-z]+/'
			].join(', ')
		},
		"edits: { union: { 0: variant('list', { default: true }), 1: variant('prefix') } }",
		{ bindings: "edits: { union_list: { '.': merge('or_union', ['union_list', 'union_prefix']) } }" }
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	nodeMap.scc = computeNodeSCC(nodeMap);
	const rs = emitRenderModule('rust', emittedTemplates({ or_union: slot('item') }), nodeMap, generatedIdTables, { joins: NO_JOINS }).nodeRs.contents;
	const fn = rs.slice(rs.indexOf('fn render_or_union<'));
	return fn.slice(fn.indexOf('let item = ListView {'), fn.indexOf('    };'));
}

describe('a fold whose forms differ by a leading token', () => {
	it('writes the token before the first item only when its list holds one item', async () => {
		expect(await foldListView()).toContain('leading: ::sittir_core::view::SlotItems::count(&node.item()) == 1,');
	});
});
