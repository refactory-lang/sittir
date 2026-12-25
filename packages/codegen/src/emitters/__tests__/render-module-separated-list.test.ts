/**
 * render-module.ts — a list kind's render wiring.
 *
 * Covers:
 * - renderNodeDataStruct: `delimiter`/`separator_kind`
 *   sibling node-struct fields, gated on leadingDelimiter/trailingDelimiter/
 *   separatorRule exactly like wrap.ts's `emitSeparatedListWrap` wire capture.
 * - renderTypedBranchFn: the `leading`/`trailing`/`separator` of the list
 *   view, read from the list's slot. Each list is built
 *   as the compiler builds it: its slot comes from the list's own rule, so
 *   the slot carries the separator and its delimiters.
 */

import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { collectGeneratedKindEntries } from '../../dsl/symbol-table.ts';
import { emittedTemplates } from './support/emitted-templates.ts';
import { slot } from '@sittir/model/render-body';
import { NO_JOINS } from '@sittir/model/join-seams';
import { findEntryForKindName, findEntryForLiteralText } from '@sittir/model/symbol-table';
import { CHOICE, FIELD, PATTERN, REPEAT1, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { preference } from '../../dsl/primitives/preference.ts';
import { registerOptions } from '../../compiler/model/site-preferences.ts';
import {
	AssembledBranch,
	AssembledPattern,
	AssembledList,
	type AssembledNode,
	type SeparatedListElementRule
} from '../../compiler/model/node-map.ts';
import type { SeqRule, RenderRule } from '@sittir/model/rule';
import type { GeneratedIdTables } from '../../dsl/symbol-table.ts';
import { layoutNodes, makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { flatten } from '../../compiler/flatten.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { resolveRenderRules, whitespaceTextOf } from '../../compiler/model/render-rules.ts';
import { collectSitePreferences } from '../../compiler/model/site-preferences.ts';
import { computeNodeSCC } from '../../compiler/scc.ts';
import { emitRenderModule } from '../render-module.ts';
import { runTemplateEmitter, stampStaticSpacing } from '../templates.ts';
import { nodeRsText } from './node-rs-text.ts';
import { listViewOf } from './render-functions.ts';

function makeMemberNodeMap(rule: SeparatedListElementRule, opts: { separatorRule: RenderRule | undefined }, kindEntries: readonly GeneratedKindEntry[]) {
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'member_list',
		new AssembledList('member_list', rule, { kindEntries }, {
			separatorRule: opts.separatorRule,
			kindEntries: collectGeneratedKindEntries(GENERATED_ID_TABLES),
			simplifiedRule: rule,
			renderRule: rule
		})
	);
	nodes.set('member', new AssembledPattern('member', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	for (const [kind, node] of layoutNodes(kindEntries)) nodes.set(kind, node);
	return makeNodeMapWith(nodes);
}

/**
 * Plain 'branch' node with a repeated NAMED field ('items', a list-shaped
 * slot just like AssembledList's content) and no separator: its list view
 * writes no separator and no delimiter, and the node gets no `delimiter` or
 * `separator_kind` field.
 */
function makeBranchWithListFieldNodeMap(kindEntries: readonly GeneratedKindEntry[]) {
	const parentRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{
				type: FIELD,
				name: 'items',
				content: {
					type: REPEAT1,
					content: { type: SYMBOL, name: 'member' }
				}
			}
		]
	};
	const nodes = new Map<string, AssembledNode>();
	const parentRender = flatten(parentRule);
	nodes.set('branch_with_list_field', new AssembledBranch('branch_with_list_field', parentRender, parentRender, { kindEntries }));
	nodes.set('member', new AssembledPattern('member', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	for (const [kind, node] of layoutNodes(kindEntries)) nodes.set(kind, node);
	return makeNodeMapWith(nodes);
}

const GENERATED_ID_TABLES: GeneratedIdTables = { folds: new Map(),
	kindIds: {
		branch_with_list_field: 5,
		member_list: 1,
		member: 2,
		comma: {
			id: 3,
			parser: {
				cSymbol: 'anon_sym_COMMA',
				parserName: 'comma',
				symbolName: ',', literalText: ',',
				anon: true,
				aux: false,
				alias: false,
				hidden: false
			}
		},
		semi: {
			id: 4,
			parser: {
				cSymbol: 'anon_sym_SEMI',
				parserName: 'semi',
				symbolName: ';', literalText: ';',
				anon: true,
				aux: false,
				alias: false,
				hidden: false
			}
		}
	},
	fieldIds: { items: 1 },
	sourceArtifact: 'test', parser: null
};

describe('renderNodeDataStruct — separatedList sibling fields', () => {
	it('emits delimiter/separator_kind for a nonterminal separator with both flanks optional', async () => {
		const sepChoice: RenderRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: ',' },
				{ type: STRING, value: ';' }
			]
		};
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: sepChoice, trailing: 'optional', leading: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries)).nodeMap;
		const emitted = await nodeRsText(emitRenderModule('rust', emittedTemplates({}), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS }));

		expect(emitted).toContain('pub delimiter: Option<::sittir_core::types::Delimiter>,');
		expect(emitted).toContain('pub separator_kind: Option<KindId>,');
		expect(emitted).toContain('wire(key = "_delimiter")');
		expect(emitted).toContain('wire(key = "_separator")');
	});

	it('omits separator_kind for a literal-separator node with only an optional trailing flank', async () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',', resolvedKindId: 3 }, trailing: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries)).nodeMap;
		const emitted = await nodeRsText(emitRenderModule('rust', emittedTemplates({}), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS }));

		expect(emitted).not.toContain('pub separator_kind:');
		expect(emitted).toContain('pub delimiter: Option<::sittir_core::types::Delimiter>,');
	});

	it('emits no sibling fields at all for a mandatory (non-optional) literal separator', async () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'array',
			separator: { value: { type: STRING, value: ',', resolvedKindId: 3 } }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries)).nodeMap;
		const emitted = await nodeRsText(emitRenderModule('rust', emittedTemplates({}), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS }));

		expect(emitted).not.toContain('pub separator_kind:');
		expect(emitted).not.toContain('pub delimiter:');
	});
});

describe('the list view of a separated list', () => {
	it('resolves leading/trailing from the node-struct fields and separator via a KindId match, for a nonterminal separator with both flanks optional', async () => {
		const sepChoice: RenderRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: ',' },
				{ type: STRING, value: ';' }
			]
		};
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: sepChoice, trailing: 'optional', leading: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries)).nodeMap;
		const parts = emitRenderModule('rust', emittedTemplates({ member_list: slot('member') }), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS });

		expect(listViewOf(parts, 'render_member_list')).toMatchObject({
			candidates: [{ kindId: 3, text: ',' }, { kindId: 4, text: ';' }],
			leading: { mode: 'optional' },
			trailing: { mode: 'optional' }
		});
	});

	it('fills separator_kind from the declared separator site and falls back to the declared token', async () => {
		const sepChoice: RenderRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: ',' },
				{ type: STRING, value: ';' }
			]
		};
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: sepChoice, trailing: 'optional', leading: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries)).nodeMap;
		const options = { member_list: { 'member:/separator/kind': preference('semi') } } as never;
		registerOptions({ nodeMap, kindEntries: collectGeneratedKindEntries(GENERATED_ID_TABLES), options });
		const parts = emitRenderModule('rust', emittedTemplates({ member_list: slot('member') }), nodeMap, GENERATED_ID_TABLES, {
			renderRules: { rules: {} },
			options,
			joins: NO_JOINS
		});
		const emitted = await nodeRsText(parts);

		expect(emitted).toContain('::sittir_core::prepare::Setting::fill(&mut parts.separator_kind, overlay, ctx.options.site_arm(options::SITE_MEMBER_LIST_MEMBER_SEPARATOR).arm);');
		expect(emitted).not.toContain('SlotTarget::separators');
		expect(emitted).not.toContain('set_slot_tokens');
		expect(listViewOf(parts, 'render_member_list').separator).toBe(';');
	});

	it('always writes a mandatory leading flank while trailing still reads the wire-captured optional flank', async () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',', resolvedKindId: 3 }, leading: 'mandatory', trailing: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries)).nodeMap;
		const parts = emitRenderModule('rust', emittedTemplates({ member_list: slot('member') }), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS });

		expect(listViewOf(parts, 'render_member_list')).toMatchObject({ leading: { mode: 'mandatory' }, trailing: { mode: 'optional' } });
		// A 'mandatory' flank has no per-instance capture — no leading_sep field.
		expect(await nodeRsText(parts)).toContain('pub delimiter: Option<::sittir_core::types::Delimiter>,');
	});

	it('emits literal false/false and the plain literal separator for a mandatory literal separator (no capture fields)', async () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'array',
			separator: { value: { type: STRING, value: ',', resolvedKindId: 3 } }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries)).nodeMap;
		const parts = emitRenderModule('rust', emittedTemplates({ member_list: slot('member') }), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS });

		const list = listViewOf(parts, 'render_member_list');
		expect(list).toMatchObject({ separator: ',', leading: { mode: 'none' }, trailing: { mode: 'none' } });
		expect(list.candidates).toBeUndefined();
	});

	it('resolves only trailing from the node-struct field for a literal separator with an optional trailing flank', async () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',', resolvedKindId: 3 }, trailing: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries)).nodeMap;
		const parts = emitRenderModule('rust', emittedTemplates({ member_list: slot('member') }), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS });

		expect(listViewOf(parts, 'render_member_list')).toMatchObject({ leading: { mode: 'none' }, trailing: { mode: 'optional' } });
	});

	it('resolves only leading from the node-struct field for a literal separator with an optional leading flank (mirror of the trailing-only case)', async () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',', resolvedKindId: 3 }, leading: 'optional' }
		};
		const nodeMap = withGeneratedIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries)).nodeMap;
		const parts = emitRenderModule('rust', emittedTemplates({ member_list: slot('member') }), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS });

		expect(listViewOf(parts, 'render_member_list')).toMatchObject({ leading: { mode: 'optional' }, trailing: { mode: 'none' } });
	});

	it("gives a plain branch kind's list-shaped field without a separator leading:false/trailing:false and no list-kind fields", async () => {
		const nodeMap = withGeneratedIdTables((kindEntries) => makeBranchWithListFieldNodeMap(kindEntries)).nodeMap;
		const parts = emitRenderModule('rust', emittedTemplates({ branch_with_list_field: slot('items') }), nodeMap, GENERATED_ID_TABLES, { joins: NO_JOINS });
		const emitted = await nodeRsText(parts);

		expect(emitted).not.toContain('pub delimiter:');
		expect(emitted).not.toContain('pub separator_kind:');
		const list = listViewOf(parts, 'render_branch_with_list_field');
		expect(list).toMatchObject({ separator: '', leading: { mode: 'none' }, trailing: { mode: 'none' } });
		expect(list.candidates).toBeUndefined();
	});
});

describe('the edge after a list whose separators are kinds of their own', () => {
	const rules = [
		"source: ($) => seq('{', optional($.items), '}')",
		"items: ($) => seq($.word, repeat(seq(choice($.line_end, ';'), $.word)), optional(choice($.line_end, ';')))",
		'line_end: () => /\\n+/'
	].join(', ');

	it('holds one row for each separator, by the id of its kind', async () => {
		const raw = await evaluateTempGrammar({ extras: '/ /', rules }, "options: { indent: preference(' '), items: { 'item:/separator/kind': preference('line_end'), after: preference('tight') } }");
		const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
		nodeMap.scc = computeNodeSCC(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const rulesConfig = { nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) };
		const renderRules = resolveRenderRules(rulesConfig, (spaced) => stampStaticSpacing(nodeMap, 'demo', spaced, kindEntries, NO_JOINS)).seamed;
		collectSitePreferences({ nodeMap, kindEntries, renderRules, options: raw.options });
		const templates = runTemplateEmitter({ grammar: 'demo', nodeMap, kindEntries, renderRules, joins: NO_JOINS });
		const { optionsInput } = emitRenderModule('demo', templates, nodeMap, generatedIdTables, { renderRules, renderAs: raw.renderAs, options: raw.options, joins: NO_JOINS, envelopePins: {} });
		const idOf = (text: string): number => (findEntryForKindName(kindEntries, text) ?? findEntryForLiteralText(kindEntries, text))!.id;
		const site = optionsInput.spacingSites.findIndex(({ address }) => address === 'items_end');
		const { afterBounds } = optionsInput.edgeSites[optionsInput.edgeRows[idOf('items')]!]!;
		expect(afterBounds).toEqual(['word', ';', 'line_end'].map((text) => ({ next: idOf(text), marks: [{ at: 'flank', site }] })));
	});
});
