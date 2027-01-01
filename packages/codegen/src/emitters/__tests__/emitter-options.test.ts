import { describe, expect, it } from 'vitest';
import { deriveAddressTables, hintEmitterOf, hintText, hintType, optionArmOf, optionArmsType, type ArmResolver } from '../options.ts';
import { literalType, objectType, qualifiedIdentifier, typeIdentifier, unionType } from '../type-expression.ts';
import type { OptionArm } from '../inputs/consts-options.ts';
import type { PreferenceArm, SitePreference } from '../../compiler/model/site-preferences.ts';
import { parseSpacingAddress, siteKey, spacingLabelOf } from '../../dsl/primitives/spacing.ts';
import type { SpacingAddress } from '@semmetree/model/spacing';
import { makeSiteKindsNodeMap } from '../../__tests__/helpers/node-map-fixtures.ts';

const armType: ArmResolver = (arm) => (arm.kind === undefined ? { form: 'delimiter', text: arm.value } : { form: 'kind', member: arm.kind });
const SPACING = ['tight', 'space', 'newline'].map((k) => ({ value: k, kind: k }));

function spacing(kind: string, slot: string, spacingAddress: SpacingAddress, defaultArm = 'space'): SitePreference {
	return { kind, slot, address: siteKey(slot, spacingAddress), label: spacingLabelOf(spacingAddress), arms: SPACING, defaultArm, source: 'spacing', spacing: spacingAddress };
}

function terminator(kind: string): SitePreference {
	return {
		kind,
		slot: 'terminator',
		address: 'terminator_statement_terminator',
		label: 'statement_terminator',
		arms: [
			{ value: 'automatic_semicolon', kind: 'automatic_semicolon' },
			{ value: ';', kind: 'semi' }
		],
		defaultArm: ';',
		source: 'declared'
	};
}

describe('hintEmitterOf', () => {
	const kindEntries = [
		{ kind: 'comma', member: 'Comma', symbolName: ',', literalText: ',', anon: true },
		{ kind: 'semi', member: 'Semi', symbolName: ';', literalText: ';', anon: true },
		{ kind: 'tight', member: 'tight' },
		{ kind: 'space', member: 'space' },
		{ kind: 'newline', member: 'newline' }
	];

	const whitespaceArms: OptionArm[] = ['tight', 'space', 'newline'].map((member) => ({ form: 'kind', member }));

	it('derives Options from the kinds\' hint namespaces and the label roots; no address tables', () => {
		const delimiter: SitePreference = {
			kind: 'formal_parameters',
			slot: 'elements',
			address: 'elements_delimiter',
			label: 'delimiter',
			arms: [{ value: 'Delimiter.Trailing' }],
			defaultArm: 'Delimiter.None',
			source: 'delimiter'
		};
		const sites = [terminator('return_statement'), spacing('formal_parameters', 'elements', { at: 'separator', token: 'comma', side: 'after' }), delimiter];
		const aliases = { whitespace: whitespaceArms, layout: whitespaceArms };
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), armType, new Map());
		const hints = hintEmitterOf(addresses, kindEntries, aliases, new Set(['formal_parameters']));
		expect(hintText(hints.roots.find((r) => r.name === 'formal_parameters')!.body)).toBe('{ readonly elements?: { readonly delimiter?: Delimiter.Trailing; readonly separator?: { readonly comma?: { readonly after?: WhitespaceKindId } } } }');
		expect(hints.roots.filter((r) => r.label).map((r) => [r.name, r.key])).toEqual([['return_statement', 'returnStatement']]);
		const labels = hints.roots.filter((r) => r.label);
		expect(labels.map((r) => hintText(r.body))).toEqual(['{ readonly terminator?: { readonly statementTerminator?: TSKindId.automatic_semicolon | TSKindId.semi } }']);
	});

	it('spells every key camel-cased, including literal tokens and list kinds', () => {
		const entries = [...kindEntries, { kind: 'colon_colon', member: 'ColonColon', symbolName: '::', literalText: '::', anon: true }];
		const site: SitePreference = { kind: 'token_tree_punctuation', slot: 'colon_colon', address: 'colon_colon_after', label: 'colon_colon_after', arms: SPACING, defaultArm: 'tight', source: 'spacing', spacing: { at: 'seam', token: 'colon_colon', side: 'after' } };
		const hints = hintEmitterOf(deriveAddressTables([site], entries, makeSiteKindsNodeMap([site]), armType, new Map()), entries, undefined, new Set());
		expect(hints.roots.map((r) => [r.key, r.label])).toEqual([['tokenTreePunctuation', true]]);
		expect(hintText(hints.roots[0]!.body)).toBe('{ readonly colonColon?: { readonly after?: TSKindId.tight | TSKindId.space | TSKindId.newline } }');
	});

	it('types a site that admits indent and dedent by the wider union', () => {
		const layoutArms: OptionArm[] = [...whitespaceArms, { form: 'kind', member: 'indent' }, { form: 'kind', member: 'dedent' }];
		const WHITESPACE = ['tight', 'space', 'newline', 'indent', 'dedent'].map((k) => ({ value: k, kind: k }));
		const edge: SitePreference = { kind: 'block', slot: 'block', address: 'block_before', label: 'block_before', arms: WHITESPACE, defaultArm: 'tight', source: 'spacing', spacing: { at: 'seam', token: 'block', side: 'before' } };
		const hints = hintEmitterOf(deriveAddressTables([edge], kindEntries, makeSiteKindsNodeMap([edge]), armType, new Map()), kindEntries, { whitespace: whitespaceArms, layout: layoutArms }, new Set(['block']));
		expect(hints.roots.map((r) => [r.key, hintText(r.body)])).toEqual([['block', '{ readonly before?: LayoutKindId }']]);
	});
});

describe('hintType', () => {
	it('is an object type of optional members, each an alias, a union of arms or a nested object', () => {
		const arms: OptionArm[] = [{ form: 'kind', member: 'Comma' }, { form: 'nameless', id: 4 }, { form: 'blank' }, { form: 'delimiter', text: 'Delimiter.Trailing' }];
		expect(optionArmsType(arms)).toEqual(unionType([qualifiedIdentifier('TSKindId', 'Comma'), literalType(4), literalType(null), qualifiedIdentifier('Delimiter', 'Trailing')]));
		expect(hintType({ members: [{ key: 'after', hint: { alias: 'LayoutKindId' } }, { key: 'inner', hint: { members: [{ key: 'before', hint: { arms: [arms[0]!] } }] } }] })).toEqual(
			objectType([
				{ name: 'after', readonly: true, optional: true, type: typeIdentifier('LayoutKindId') },
				{ name: 'inner', readonly: true, optional: true, type: objectType([{ name: 'before', readonly: true, optional: true, type: qualifiedIdentifier('TSKindId', 'Comma') }]) }
			])
		);
	});
});

describe('optionArmOf', () => {
	const entries = [{ id: 1, kind: 'semi', member: 'Semi' }, { id: 2, kind: 'anon', member: 'Anon', nameless: true }];

	it('resolves a kind to its member, a nameless kind to its id, the blank arm and a delimiter member', () => {
		const armOf = optionArmOf(entries as never);
		expect([armOf({ value: ';', kind: 'semi' }), armOf({ value: 'x', kind: 'anon' }), armOf({ value: 'blank' }), armOf({ value: 'Delimiter.Trailing' })]).toEqual([
			{ form: 'kind', member: 'Semi' },
			{ form: 'nameless', id: 2 },
			{ form: 'blank' },
			{ form: 'delimiter', text: 'Delimiter.Trailing' }
		]);
	});

	it('refuses a kindless arm that is neither blank nor a delimiter member, naming the arm', () => {
		expect(() => optionArmOf(entries as never)({ value: 'TSKindId.Program' })).toThrow("arm 'TSKindId.Program' names no kind");
	});
});

describe('deriveAddressTables', () => {
	const addressArm = (arm: PreferenceArm): OptionArm => ({ form: 'kind', member: arm.kind ?? arm.value });
	const kindEntries = [
		{ kind: 'lbrace', member: 'Lbrace', symbolName: '{', literalText: '{', anon: true },
		{ kind: 'tight', member: 'Tight' },
		{ kind: 'space', member: 'Space' }
	];
	const arms = ['tight', 'space'].map((k) => ({ value: k, kind: k }));
	const site = (kind: string, slot: string, address: string): SitePreference => ({
		kind,
		slot,
		address,
		label: address,
		arms,
		defaultArm: 'tight',
		source: 'spacing',
		spacing: parseSpacingAddress(address)!
	});

	it('splits an address into the branches above a site and the site itself', () => {
		const tables = deriveAddressTables([site('block', 'lbrace', 'lbrace_after'), site('block', 'block', 'block_before')], kindEntries, makeSiteKindsNodeMap([site('block', 'lbrace', 'lbrace_after'), site('block', 'block', 'block_before')]), addressArm, new Map());
		expect(tables.roots).toEqual(['block']);
		expect(tables.branches).toEqual([
			{ path: 'block', children: ['before', 'lbrace'], segments: [{ kind: 'kind-match', name: 'block' }] },
			{
				path: 'block/lbrace',
				children: ['after'],
				segments: [
					{ kind: 'kind-match', name: 'block' },
					{ kind: 'literal', text: '{' }
				]
			}
		]);
		expect(tables.leaves.map((l) => l.path)).toEqual(['block/before', 'block/lbrace/after']);
		expect(tables.depth).toBe(3);
	});


	it('rejects a literal segment whose text has no kind entry', () => {
		const orphanLiteral: SitePreference = {
			...site('block', 'lbrace', 'lbrace_after'),
			path: [{ kind: 'kind-match', name: 'block' }, { kind: 'literal', text: '\u00a4' }, { kind: 'name', name: 'after' }]
		};
		expect(() => deriveAddressTables([orphanLiteral], kindEntries, makeSiteKindsNodeMap([orphanLiteral]), addressArm, new Map())).toThrow(
			'options: literal "\u00a4" has no kind name'
		);
	});

	it('rejects a literal and a same-spelled name segment at the same position', () => {
		const entries = [...kindEntries, { kind: 'comma', member: 'Comma', symbolName: ',', literalText: ',', anon: true }];
		const literalSite: SitePreference = {
			...site('block', 'lbrace', 'lbrace_after'),
			path: [{ kind: 'kind-match', name: 'block' }, { kind: 'literal', text: ',' }, { kind: 'name', name: 'after' }]
		};
		const nameSite: SitePreference = {
			...site('block', 'lbrace', 'lbrace_after'),
			path: [{ kind: 'kind-match', name: 'block' }, { kind: 'name', name: 'comma' }, { kind: 'name', name: 'after' }]
		};
		expect(() => deriveAddressTables([literalSite, nameSite], entries, makeSiteKindsNodeMap([literalSite, nameSite]), addressArm, new Map())).toThrow(
			"options: address 'block/comma' names two segments"
		);
	});
});
