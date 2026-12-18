import { stampConfigFacts } from '../../compiler/model/node-map.ts';
/**
 * factories.ts — 'separatedList' construct/factory emission (separator-as-slot
 * Task 6).
 *
 * Covers the dedicated `emitSeparatedList` factory shape: positional
 * `elements` argument, plus a trailing options object (only emitted when at
 * least one of separatorKind/leading/trailing genuinely varies per-instance)
 * for `separatorKind`/`leading`/`trailing` overrides — mirroring wrap.ts's
 * `_separator`/`_delimiter` wire-key naming
 * so the same three concepts share one naming scheme across
 * capture/render/construct. The elements' own storage key is NOT a fixed
 * `_content` bucket — it's the fixture's real single-field canonical slot
 * name (`_member`, via `canonicalSeparatedListField`, shared.ts).
 */

import { collectGeneratedKindEntries } from '../../dsl/symbol-table.ts';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, PATTERN, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import {
	AssembledBranch,
	AssembledNonterminal,
	AssembledPattern,
	AssembledList,
	type AssembledNode,
	type SeparatedListElementRule,
	storageNodeOf
} from '../../compiler/model/node-map.ts';
import type { RenderRule, SimplifiedRule } from '@sittir/model/rule';
import {kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

// A bare SYMBOL rule is structurally identical across compiler phases, but
// `simplifiedRule`/`renderRule` are nominally branded (SimplifiedRule/RenderRule
// each carry a distinct `__brand?: never` marker) — one single-typed constant
// can't satisfy both, so each gets its own phase-typed declaration.
const MEMBER_ELEMENT_SIMPLIFIED_RULE: SimplifiedRule = { type: SYMBOL, name: 'member' };
const MEMBER_ELEMENT_RENDER_RULE: RenderRule = { type: SYMBOL, name: 'member' };

function makeMemberNodeMap(rule: SeparatedListElementRule, opts: { separatorRule: RenderRule | undefined }, kindEntries: readonly GeneratedKindEntry[]) {
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'member_list',
		new AssembledList('member_list', rule, { kindEntries }, { kindEntries,
			separatorRule: opts.separatorRule,
			simplifiedRule: rule,
			renderRule: rule
		})
	);
	nodes.set('member', new AssembledPattern('member', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

const KIND_ENTRIES: KindEnumEntry[] = [
	{ id: 1, kind: 'member_list', member: 'MemberList' },
	{ id: 2, kind: 'member', member: 'Member' },
	{ id: 3, kind: 'comma', member: 'Comma', symbolName: ',', literalText: ',', anon: true },
	{ id: 4, kind: 'semi', member: 'Semi', symbolName: ';', literalText: ';', anon: true }
];
const ID_TABLES = kindIdTablesOf(KIND_ENTRIES);

function emit(nodeMap: ReturnType<typeof makeMemberNodeMap>, resolved?: { readonly separator?: string; readonly delimiter?: string }): string {
	const node = nodeMap.nodes.get('member_list');
	const storage = node === undefined ? undefined : storageNodeOf(node);
	if (storage instanceof AssembledList) {
		if (resolved?.separator !== undefined) storage.resolvedSeparatorArm = resolved.separator;
		if (resolved?.delimiter !== undefined) storage.resolvedDelimiterArm = resolved.delimiter;
	}
	return emitFactories({ grammar: 'test', nodeMap, generatedIdTables: ID_TABLES });
}

function makeMultiKindMemberNodeMap(kindEntries: readonly GeneratedKindEntry[]): ReturnType<typeof makeNodeMapWith> {
	// multiplicity: 'array' (not 'nonEmptyArray') deliberately — the elements
	// type takes the bare-array form ("(A | B)[]") rather than
	// NonEmptyArray<A | B>, which is the actual shape the union-parenthesization
	// guard protects (a NonEmptyArray<...> wrapper never needs the extra
	// parens; only a bare `[]` suffix appended directly to a multi-member
	// union does).
	const contentMembers = [
		{ type: SYMBOL, name: 'memberA' },
		{ type: SYMBOL, name: 'memberB' }
	] as const;
	const rule: SeparatedListElementRule = {
		type: CHOICE,
		members: [...contentMembers],
		multiplicity: 'array',
		separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
	};
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'member_list',
		new AssembledList('member_list', rule, { kindEntries }, { kindEntries,
			separatorRule: undefined,
			simplifiedRule: rule,
			renderRule: rule
		})
	);
	nodes.set('memberA', new AssembledPattern('memberA', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set('memberB', new AssembledPattern('memberB', { type: PATTERN, value: '[0-9]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('factories emitter — separatedList', () => {
	it('nonterminal separator with both flanks optional: elements + options{separatorKind,leading,trailing}', () => {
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
		const emitted = emit(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries), ID_TABLES).nodeMap, { separator: 'semi' });

		expect(emitted).toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(...elements: A & RefuseUndeclared<A>): ');
		expect(emitted).toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(options: ');
		expect(emitted).toContain('separator?: TSKindId.Comma | TSKindId.Semi');
		expect(emitted).toContain('delimiter?: Delimiter.None | Delimiter.Leading | Delimiter.Trailing | Delimiter.Both');
		expect(emitted).toContain('_member');
		expect(emitted).toContain('_separator');
		expect(emitted).toContain('_delimiter');
		expect(emitted).toContain('const _delimiter = options.delimiter;');
		expect(emitted).toContain('const _separator = options.separator;');
		expect(emitted).not.toContain('options.separator ??');
		expect(emitted).toMatch(/case "separator":\s+return applySetter\(args, \(v: TSKindId\.Comma \| TSKindId\.Semi\) =>/);
		expect(emitted).not.toContain('Record<string, number>');
	});

	it('a choice separator with no declared default is a required construction input', () => {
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
			separator: { value: sepChoice, trailing: 'optional' }
		};
		const emitted = emit(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries), ID_TABLES).nodeMap);
		expect(emitted).not.toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(...elements: A & RefuseUndeclared<A>): ');
		expect(emitted).toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(options: ');
		expect(emitted).toContain('separator: TSKindId.Comma | TSKindId.Semi');
		expect(emitted).not.toContain('separator?:');
		expect(emitted).toContain("if (options.separator === undefined) throw new Error('member_list: its separator has no declared default; pass options.separator');");
		expect(emitted).toContain('const _separator = options.separator;');
	});

	it('literal separator with only an optional trailing flank (mirrors with_clause_bare/expression_statement_tuple/lambda_parameters): no separatorKind, no leading', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
		};
		const emitted = emit(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap);

		expect(emitted).toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(...elements: A & RefuseUndeclared<A>): ');
		expect(emitted).toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(options: ');
		expect(emitted).not.toContain('separator?:');
		expect(emitted).toContain('delimiter?: Delimiter.None | Delimiter.Trailing');
		expect(emitted).not.toContain('_separator');
		expect(emitted).toContain('_delimiter');
		expect(emitted).toContain('const _delimiter = options.delimiter;');
	});

	it('literal separator with both flanks optional (mirrors object_type_content_comma/_semi): leading + trailing, no separatorKind', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional', leading: 'optional' }
		};
		const emitted = emit(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap);

		expect(emitted).not.toContain('separator?:');
		expect(emitted).toContain('delimiter?: Delimiter.None | Delimiter.Leading | Delimiter.Trailing | Delimiter.Both');
		expect(emitted).not.toContain('_separator');
		expect(emitted).toContain('_delimiter');
		expect(emitted).toContain('const _delimiter = options.delimiter;');
	});

	it('literal separator with mandatory-only (no optional flanks): no options object at all — bare elements signature', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' } }
		};
		const emitted = emit(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap);

		expect(emitted).toContain('export function buildMemberList<A extends NonEmptyArgs<Admit<T.Member>>>(...elements: A & RefuseUndeclared<A>): T.MemberList.Bound;');
		expect(emitted).toContain('export function buildMemberList<V extends ListItems<NonEmptyArgs<Admit<T.Member>>>>(elements: V & RefuseUndeclared<V>): T.MemberList.Bound;');
		expect(emitted).toContain('export function buildMemberList(...given: unknown[]): T.MemberList.Bound {');
		expect(emitted).not.toContain('options');
		expect(emitted).not.toContain('_separator');
		expect(emitted).not.toContain('_delimiter');
	});

	it('multi-kind element choice on a plain (non-nonEmpty) repeat: parenthesizes the union before appending []', () => {
		const emitted = emit(withIdTables((kindEntries) => makeMultiKindMemberNodeMap(kindEntries), ID_TABLES).nodeMap);

		// Correct: the union is parenthesized before the array suffix.
		expect(emitted).toContain('export function buildMemberList<A extends Admit<T.MemberA | T.MemberB>[]>(...elements: A & RefuseUndeclared<A>): ');
		expect(emitted).toContain('export function buildMemberList<V extends ListItems<Admit<T.MemberA | T.MemberB>[]>>(elements: V & RefuseUndeclared<V>): ');
		// The precedence bug this guards against: `[]` binding to the LAST
		// union member alone instead of the whole union.
		expect(emitted).not.toContain('T.MemberA | T.MemberB[]');
		// Same guard applies to the element setter's rest-param type. The
		// setter is named after the canonical element slot — `contents`, the
		// array slot's plural, when the grammar left it unnamed — not a sigil.
		expect(emitted).toMatch(/case "contents":\s+return applySetter\(args, \(\.\.\.vs: Admit<T\.MemberA \| T\.MemberB>\[\]\) =>/);
	});

	it('an envelope forwarding to a repeat1 separated list gets the options-first overload before the elements-only one, for its items and for one array of them, the array form last', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional', leading: 'optional' }
		};
		const nodeMap = withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap;
		const listNode = nodeMap.nodes.get('member_list')!;
		const forwardingSlot = new AssembledNonterminal({
			values: [{ node: listNode, multiplicity: 'single' }],
			hasTrailingDelimiter: false,
			hasLeadingDelimiter: false,
			sourceRuleIds: []
		});
		const generatedIdTables = kindIdTablesOf([...KIND_ENTRIES, { id: 5, kind: 'wrapper' }]);
		nodeMap.nodes.set(
			'wrapper',
			new AssembledBranch('wrapper', MEMBER_ELEMENT_SIMPLIFIED_RULE, MEMBER_ELEMENT_RENDER_RULE, {
				kindEntries: collectGeneratedKindEntries(generatedIdTables),
				slots: [forwardingSlot]
			})
		);
		nodeMap.normalizedRules['wrapper'] = MEMBER_ELEMENT_RENDER_RULE;
		stampConfigFacts(nodeMap.nodes.values());
		const emitted = emitFactories({ grammar: 'test', nodeMap, generatedIdTables });

		const wrapperOverloads = [...emitted.matchAll(/^export function buildWrapper(<[^\n]*>)?\(([^\n]*)\): ReturnType<typeof _buildWrapper>;$/gm)].map(
			(m) => ({ typeParams: m[1], params: m[2]! })
		);
		const forms = [
			{ typeParams: '<A extends NonEmptyArgs<Admit<T.Member>>>', elements: '...elements: A & RefuseUndeclared<A>' },
			{ typeParams: '<V extends ListItems<NonEmptyArgs<Admit<T.Member>>>>', elements: 'elements: V & RefuseUndeclared<V>' }
		];
		const indices = forms.map((form) => ({
			optionsFirst: wrapperOverloads.findIndex((p) => p.typeParams === form.typeParams && p.params.startsWith('options: ') && p.params.endsWith(form.elements)),
			elementsOnly: wrapperOverloads.findIndex((p) => p.typeParams === form.typeParams && p.params === form.elements)
		}));
		for (const { optionsFirst, elementsOnly } of indices) {
			expect(optionsFirst).toBeGreaterThanOrEqual(0);
			expect(elementsOnly).toBeGreaterThan(optionsFirst);
		}
		expect(indices[1]!.elementsOnly).toBe(wrapperOverloads.length - 1);
	});
});
