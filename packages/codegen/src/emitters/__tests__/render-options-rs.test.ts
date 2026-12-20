import { describe, expect, it } from 'vitest';
import { SEAM_DECLARED, edgeSitesOf, planRenderOptions, renderOptionsRs, seatTableName, seatTablesOf } from '../render-options-rs.ts';
import { deriveAddressTables, optionArmOf } from '../options.ts';
import { parseSpacingAddress } from '../../dsl/primitives/spacing.ts';
import type { SitePreference } from '../../compiler/model/site-preferences.ts';
import { makeMinimalNodeMap, makeSiteKindsNodeMap, displayFamilyNodeMap, withGeneratedIdTables, withGeneratedIdTablesNode } from '../../__tests__/helpers/node-map-fixtures.ts';
import { AssembledPunctuation } from '../../compiler/model/node-map.ts';
import { collectKindEntries, findKindEntry } from '../../compiler/model/kind-discriminant.ts';
import { NO_JOINS } from '@sittir/model/join-seams';
import { EmitHaltedError } from '../../types/diagnostics.ts';
import { STRING } from '@sittir/model/rule-types'; // @rule-type-consts
import { DEDENT_TEXT, INDENT_TEXT } from '@sittir/model/spacing';

const SPACING = ['tight', 'space', 'newline'].map((k) => ({ value: k, kind: k }));
const kindEntries = [
	{ kind: 'tight', member: 'Tight', id: 167 },
	{ kind: 'space', member: 'Space', id: 168 },
	{ kind: 'newline', member: 'Newline', id: 169 },
	{ kind: 'semi', member: 'Semi', id: 20, symbolName: ';', literalText: ';', anon: true },
	{ kind: 'automatic_semicolon', member: 'AutomaticSemicolon', id: 160 },
	{ kind: 'lparen', member: 'Lparen', id: 21, symbolName: '(', literalText: '(', anon: true },
	{ kind: 'rparen', member: 'Rparen', id: 22, symbolName: ')', literalText: ')', anon: true }
];
const BASE_KIND_ENTRIES = kindEntries;

const sites: SitePreference[] = [
	{ kind: 'formal_parameters', slot: 'elements', address: 'elements_separator_space_before', label: 'comma_separator_space_before', arms: SPACING, defaultArm: 'tight', source: 'spacing', spacing: { at: 'separator', token: 'comma', side: 'before' } },
	{ kind: 'formal_parameters', slot: 'elements', address: 'elements_separator_space_after', label: 'comma_separator_space_after', arms: SPACING, defaultArm: 'space', source: 'spacing', spacing: { at: 'separator', token: 'comma', side: 'after' } },
	{ kind: 'formal_parameters', slot: 'elements', address: 'elements_delimiter', label: 'delimiter', arms: [{ value: 'Delimiter.Trailing' }], defaultArm: 'Delimiter.None', source: 'delimiter' },
	{ kind: '_statement_block', slot: 'statements', address: 'statements_separator_space', label: 'empty_separator_space', arms: SPACING, defaultArm: 'newline', source: 'spacing', spacing: { at: 'separator', token: 'empty' } },
	{
		kind: 'return_statement',
		slot: 'terminator',
		address: 'terminator_statement_terminator',
		label: 'statement_terminator',
		arms: [
			{ value: 'automatic_semicolon', kind: 'automatic_semicolon' },
			{ value: ';', kind: 'semi' }
		],
		defaultArm: ';',
		source: 'declared'
	},
	{ kind: 'call_expression', slot: 'lparen', address: 'lparen_before', label: 'lparen_before', arms: SPACING, defaultArm: 'tight', source: 'spacing', spacing: { at: 'seam', token: 'lparen', side: 'before' } }
];
const whitespaceText = new Map([
	['tight', ''],
	['space', ' '],
	['newline', '\n']
]);

describe('planRenderOptions', () => {
	it('recognizes external depth tokens even when a grammar offers neither as a spacing option', () => {
		const entries = [{ kind: 'push', member: 'Push', id: 170 }, { kind: 'pop', member: 'Pop', id: 171 }];
		const nodeMap = makeSiteKindsNodeMap(entries);
		nodeMap.nodes.get('push')!.externalRole = 'indent';
		nodeMap.nodes.get('pop')!.externalRole = 'dedent';
		const plan = planRenderOptions([], [...kindEntries, ...entries], nodeMap, NO_JOINS, whitespaceText, undefined, 'python');
		expect([plan.indentId, plan.dedentId]).toEqual([170, 171]);
		expect(plan.depthSites).toEqual([]);
		expect(plan.whitespaceText.map(({ id }) => id)).toEqual([167, 168, 169]);
	});

	it('refuses a grammar that declares a depth move both as a fixed-text marker and as an external token, in either node order', () => {
		const external = [{ kind: 'push', member: 'Push', id: 170 }, { kind: 'pop', member: 'Pop', id: 171 }];
		const markers = [{ kind: 'indent', member: 'Indent', id: 172 }, { kind: 'dedent', member: 'Dedent', id: 173 }];
		const text = new Map([...whitespaceText, ['indent', INDENT_TEXT], ['dedent', DEDENT_TEXT]]);
		for (const order of [[...external, ...markers], [...markers, ...external]]) {
			const nodeMap = makeSiteKindsNodeMap(order);
			nodeMap.nodes.get('push')!.externalRole = 'indent';
			nodeMap.nodes.get('pop')!.externalRole = 'dedent';
			for (const [kind, value] of [['indent', INDENT_TEXT], ['dedent', DEDENT_TEXT]] as const) {
				nodeMap.nodes.set(kind, withGeneratedIdTablesNode((entries) => new AssembledPunctuation(kind, { type: STRING, value }, { kindEntries: entries })));
			}
			expect(() => planRenderOptions([], [...kindEntries, ...external, ...markers], nodeMap, NO_JOINS, text, undefined, 'python')).toThrow('depth-move-declared-twice');
		}
	});

	it('plans a grammar whose whitespace marker and depth member name one kind', () => {
		const members = [{ kind: '_indent', member: 'Indent', id: 172 }, { kind: '_dedent', member: 'Dedent', id: 173 }];
		const nodeMap = makeSiteKindsNodeMap(members);
		nodeMap.nodes.get('_indent')!.externalRole = 'indent';
		nodeMap.nodes.get('_dedent')!.externalRole = 'dedent';
		const text = new Map([...whitespaceText, ['indent', INDENT_TEXT], ['dedent', DEDENT_TEXT]]);
		const plan = planRenderOptions([], [...kindEntries, ...members], nodeMap, NO_JOINS, text, undefined, 'rust');
		expect([plan.indentId, plan.dedentId]).toEqual([172, 173]);
	});

	it('plans a grammar whose depth moves are whitespace markers only', () => {
		const markers = [{ kind: 'indent', member: 'Indent', id: 172 }, { kind: 'dedent', member: 'Dedent', id: 173 }];
		const text = new Map([...whitespaceText, ['indent', INDENT_TEXT], ['dedent', DEDENT_TEXT]]);
		const plan = planRenderOptions([], [...kindEntries, ...markers], makeSiteKindsNodeMap(markers), NO_JOINS, text, undefined, 'rust');
		expect([plan.indentId, plan.dedentId]).toEqual([172, 173]);
	});

	it('flags a kind whose last token can join what follows from the join facts, and no other', () => {
		const joins = { ...NO_JOINS, joinsNextKinds: new Set(['lparen']) };
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), joins, whitespaceText, undefined, 'rust');
		expect(plan.kindFlags.find((row) => row.id === 21)?.flags).toBe(1 | 16);
		expect(plan.kindFlags.find((row) => row.id === 22)?.flags).toBe(1);
	});

	it('flags each kind holding its own text, a text leaf or an interior, and no kind a walk enters', () => {
		const OWN_TEXT = 8;
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeMinimalNodeMap);
		const entries = collectKindEntries(nodeMap, generatedIdTables);
		const plan = planRenderOptions([], entries, nodeMap, NO_JOINS, new Map(), undefined, 'rust');
		const ownText = (kind: string) => ((plan.kindFlags.find((row) => row.id === findKindEntry(entries, kind)?.id)?.flags ?? 0) & OWN_TEXT) !== 0;
		expect(['identifier', 'kw_fn', 'operator', 'call_expression'].filter(ownText)).toEqual(['identifier', 'kw_fn', 'operator']);
	});

	it('refuses a kind id its read admits both for a kind holding its own text and for a kind a walk enters', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeMinimalNodeMap);
		const entries = collectKindEntries(nodeMap, generatedIdTables);
		const shared = findKindEntry(entries, 'identifier')!.id;
		const clashing = entries.map((entry) => (entry.kind === 'call_expression' ? { ...entry, id: shared } : entry));
		expect(() => planRenderOptions([], clashing, nodeMap, NO_JOINS, new Map(), undefined, 'rust')).toThrow('own-text-id-shared');
	});

	it("carries the sides on which the grammar root's edges are flanks only, and no other kind's tight sides", () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeMinimalNodeMap);
		nodeMap.nodes.get('call_expression')!.grammarRoot = true;
		const tightSides = new Map<string, ReadonlySet<'before' | 'after'>>([
			['identifier', new Set(['before', 'after'] as const)],
			['call_expression', new Set(['after'] as const)]
		]);
		const plan = planRenderOptions([], collectKindEntries(nodeMap, generatedIdTables), nodeMap, NO_JOINS, new Map(), undefined, 'rust', [], tightSides);
		expect(plan.rootFlanks).toEqual(['after']);
	});

	it('numbers spacing and flank sites densely, in canonical path order', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		expect(plan.spacingSites.map((s) => [s.constName, s.defaultId, s.fieldIdent, s.wireKey])).toEqual([
			['SITE_CALL_EXPRESSION_LPAREN_BEFORE', 167, 'lparen_before', '_lparen_before'],
			['SITE_FORMAL_PARAMETERS_ELEMENTS_SEPARATOR_SPACE_BEFORE', 167, 'elements_separator_space_before', '_elements_separator_space_before'],
			['SITE_FORMAL_PARAMETERS_ELEMENTS_SEPARATOR_SPACE_AFTER', 168, 'elements_separator_space_after', '_elements_separator_space_after'],
			['SITE_RETURN_STATEMENT_TERMINATOR_STATEMENT_TERMINATOR', 20, 'terminator_statement_terminator', '_terminator_statement_terminator'],
			['SITE__STATEMENT_BLOCK_STATEMENTS_SEPARATOR_SPACE', 169, 'statements_separator_space', '_statements_separator_space']
		]);
		expect(plan.delimiterSites.map((s) => [s.constName, s.allowed, s.defaultBits])).toEqual([['DELIM_FORMAL_PARAMETERS_ELEMENTS', 2, 0]]);
	});

	it('carries a path table over every site, spacing and delimiter together, in canonical order', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		expect(plan.sitePaths.map((p) => p.path)).toEqual([
			'(call_expression)/"("/before',
			'(formal_parameters)/elements:/delimiter',
			'(formal_parameters)/elements:/separator/before',
			'(formal_parameters)/elements:/separator/after',
			'(return_statement)/terminator:/statement_terminator',
			'(statement_block)/statements:/separator'
		]);
		expect(plan.sitePaths).toHaveLength(plan.spacingSites.length + plan.delimiterSites.length);
		expect(plan.sitePaths[1]).toMatchObject({ path: '(formal_parameters)/elements:/delimiter', site: 'delimiter', index: 0 });
		expect(plan.sitePaths[2]).toMatchObject({ path: '(formal_parameters)/elements:/separator/before', site: 'spacing', index: 1 });
	});

	it("orders a kind's own sides after everything nested beneath them", () => {
		const edge: SitePreference = { kind: 'call_expression', slot: 'call_expression', address: 'call_expression_after', label: 'call_expression_after', arms: SPACING, defaultArm: 'tight', source: 'spacing', spacing: { at: 'seam', token: 'call_expression', side: 'after' } };
		const plan = planRenderOptions([edge, ...sites], kindEntries, makeSiteKindsNodeMap([edge, ...sites]), NO_JOINS, whitespaceText, undefined, 'rust');
		expect(plan.sitePaths.slice(0, 2).map((p) => p.path)).toEqual(['(call_expression)/"("/before', '(call_expression)/after']);
	});

	it('a declared preference site is a spacing-table site too, typed by its arms', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const term = plan.spacingSites.find((s) => s.label === 'statement_terminator')!;
		expect(term.allowedIds).toEqual([160, 20]);
		expect(term.defaultId).toBe(20);
	});

	it('a token seam site is numbered under its kind by its label', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const seam = plan.spacingSites.find((s) => s.label === 'lparen_before')!;
		expect([seam.constName, seam.fieldIdent, seam.wireKey, seam.defaultId, seam.spacing?.at]).toEqual(['SITE_CALL_EXPRESSION_LPAREN_BEFORE', 'lparen_before', '_lparen_before', 167, 'seam']);
	});

	it('a separator site rides the spacing table under its kind and fills separator_kind', () => {
		const entries = [...kindEntries, { kind: 'comma', member: 'Comma', id: 14, symbolName: ',', literalText: ',', anon: true }, { kind: 'object_type_content', member: 'ObjectTypeContent', id: 400 }];
		const site: SitePreference = {
			kind: 'object_type_content',
			slot: 'content',
			address: 'content_separator',
			label: 'separator',
			arms: [
				{ value: 'comma', kind: 'comma', separatorArm: { type: STRING, value: ',' } },
				{ value: 'semi', kind: 'semi', separatorArm: { type: STRING, value: ';' } }
			],
			defaultArm: 'semi',
			source: 'separator'
		};
		const plan = planRenderOptions([...sites, site], entries, makeSiteKindsNodeMap([...sites, site], entries as never), NO_JOINS, whitespaceText, undefined, 'rust');
		const row = plan.spacingSites.find((s) => s.role === 'separator')!;
		expect([row.constName, row.fieldIdent, row.wireKey, row.defaultId, row.allowedIds, row.spacing?.side, row.defaultText]).toEqual([
			'SITE_OBJECT_TYPE_CONTENT_CONTENT_SEPARATOR',
			'separator_kind',
			'_separator',
			20,
			[14, 20],
			undefined,
			';'
		]);
		const addresses = deriveAddressTables([...sites, site], entries, makeSiteKindsNodeMap([...sites, site], entries as never), optionArmOf(entries as never), (() => []) as never);
		const emitted = renderOptionsRs(plan, addresses, entries);
		expect(emitted).toContain('("object_type_content", "content_separator", "separator", &[KindId(14), KindId(20)]),');
		expect(emitted).toMatch(/pub static SEPARATOR_SITES: &\[Option<SiteId>\] = &\[[^\]]*Some\(SiteId\(\d+\)\)/);
		expect(emitted).toContain('separator_sites: SEPARATOR_SITES,');
	});

	it('an arm without a kind id fails loudly', () => {
		const bad: SitePreference = { ...sites[4]!, arms: [{ value: 'nope', kind: 'nope' }], defaultArm: 'nope' };
		expect(() => planRenderOptions([bad], kindEntries, makeSiteKindsNodeMap([bad]), NO_JOINS, whitespaceText, undefined, 'rust')).toThrow(/has no kind id/);
	});
});

describe('renderOptionsRs', () => {
	it('emits a static address trie over the site constants and no per-address structs', () => {
		const kindEntries = [...BASE_KIND_ENTRIES, { kind: 'comma', member: 'Comma', id: 14, symbolName: ',', literalText: ',', anon: true }];
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		const source = renderOptionsRs(plan, addresses, kindEntries);
		expect(source).toContain('pub static ADDRESSES: &[::sittir_core::options::AddressNode] = &[');
		expect(source).toContain('::sittir_core::options::AddressNode::Branch { key: "formalParameters", path: "(formal_parameters)", children: &[');
		expect(source).toContain('::sittir_core::options::AddressNode::Delimiter { key: "delimiter", sites: &[::sittir_core::options::SiteRef { site: DELIM_FORMAL_PARAMETERS_ELEMENTS, path: "(formal_parameters)/elements:/delimiter" }] },');
		expect(source).toContain(
			'::sittir_core::options::AddressNode::Spacing { key: "after", sites: &[::sittir_core::options::SiteRef { site: SITE_FORMAL_PARAMETERS_ELEMENTS_SEPARATOR_SPACE_AFTER, path: "(formal_parameters)/elements:/separator/\\",\\"/after" }] },'
		);
		expect(source).toContain('pub type Options = ::sittir_core::options::Options<Sites>;');
		expect(source).not.toContain('pub struct Options {');
		expect(source).not.toContain('FromNapiValue');
		expect(source).not.toContain('pub fn resolve(');
	});

	it('emits smoke tests for the admitted, unknown-key and refused-value shapes', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		const source = renderOptionsRs(plan, addresses, kindEntries);
		expect(source).toContain('fn an_unknown_key_is_refused()');
		expect(source).toContain('fn an_unknown_key_beneath_a_branch_names_the_branch()');
		expect(source).toContain('fn a_differing_admitted_value_changes_only_its_own_sites()');
		expect(source).toContain('fn a_value_the_site_does_not_admit_is_refused_with_its_path()');
	});

	it('emits the constants, the defaults, the resolver tables and spacing_text', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		const src = renderOptionsRs(plan, addresses, kindEntries);
		expect(src).toContain('pub const SPACING_SITE_COUNT: usize = 5;');
		expect(src).toContain('pub const DELIMITER_SITE_COUNT: usize = 1;');
		expect(src).toContain('pub const SITE_FORMAL_PARAMETERS_ELEMENTS_SEPARATOR_SPACE_AFTER: SiteId = SiteId(2);');
		expect(src).toContain('("formal_parameters", "elements_separator_space_after", "comma_separator_space_after", &[KindId(167), KindId(168), KindId(169)]),');
		expect(src).toContain('("formal_parameters", "elements_delimiter", Delimiter(2), Delimiter(0)),');
		expect(src).toContain('delimiter: DELIMITER_SITES.iter().map(|s| s.3).collect(),');
		expect(src).toContain('pub static DEPTH_SITES: &[(&str, &[SiteId])] = &[\n];');
		expect(src).toContain('KindId(167) => "",');
		expect(src).toContain('KindId(169) => "\\n",');
		expect(src).not.toContain('\\u{FDD2}');
		expect(src).toContain('        depth_sites: DEPTH_SITES,');
	});

	it('emits a SiteSpec per spacing site in vector order and wires it into the resolved options', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		const src = renderOptionsRs(plan, addresses, kindEntries);
		expect(src).toContain('pub static SITE_SPECS: &[::sittir_core::options::SiteSpec] = &[');
		const specs = src.slice(src.indexOf('pub static SITE_SPECS'), src.indexOf('];', src.indexOf('pub static SITE_SPECS')));
		expect(specs.split('::sittir_core::options::SiteSpec {').length - 1).toBe(plan.spacingSites.length);
		expect(specs).toContain(`::sittir_core::options::SiteSpec { default_arm: KindId(${plan.spacingSites[0]!.defaultId}), strength: ::sittir_core::spacing::SeamStrength::${plan.spacingSites[0]!.strength} },`);
		expect(src).toContain('        spacing: ResolvedOptions::default_spacing(SITE_SPECS),');
		expect(src).toContain('        sites: SITE_SPECS,');
	});

	it("gives a list flank its origin's strength: declared only when a preference declares it", () => {
		const flank = (origin?: SitePreference['origin']): SitePreference => ({ kind: 'arguments', slot: 'elements', address: 'elements_start', label: 'start', arms: SPACING, defaultArm: 'tight', source: 'spacing', spacing: { at: 'flank', kind: 'elements', side: 'start' }, ...(origin === undefined ? {} : { origin }) });
		const strengthOf = (site: SitePreference) =>
			planRenderOptions([...sites, site], kindEntries, makeSiteKindsNodeMap([...sites, site]), NO_JOINS, whitespaceText, undefined, 'rust').spacingSites.find((s) => s.display === 'arguments' && s.spacing?.side === 'start')?.strength;
		expect(strengthOf(flank('preference'))).toBe(SEAM_DECLARED);
		expect(strengthOf(flank())).toBe('Fallback');
	});

	it('builds a dense seat table per (kind, slot) indexed by the seated kind id, and fails on a seat whose kind has no id', () => {
		const seat = (child: string): SitePreference => ({
			kind: 'arguments',
			slot: 'elements',
			address: `elements_${child}_after`,
			label: `${child}_after`,
			arms: SPACING,
			defaultArm: 'space',
			source: 'spacing',
			spacing: { at: 'seam', token: child, side: 'after' },
			seat: { kind: child, display: child }
		});
		const entries = [...kindEntries, { kind: 'zeta', member: 'Zeta', id: 300 }, { kind: 'alpha', member: 'Alpha', id: 200 }];
		const plan = planRenderOptions([...sites, seat('zeta'), seat('alpha')], entries, makeSiteKindsNodeMap([...sites, seat('zeta'), seat('alpha')], entries as never), NO_JOINS, whitespaceText, undefined, 'rust');
		const tables = seatTablesOf(plan);
		expect(tables).toHaveLength(1);
		expect(tables[0]!.name).toBe(seatTableName('arguments', 'elements'));
		expect(tables[0]!.rows.map((r) => r.kindId)).toEqual([200, 300]);
		const src = renderOptionsRs(plan, deriveAddressTables([...sites, seat('zeta'), seat('alpha')], entries, makeSiteKindsNodeMap([...sites, seat('zeta'), seat('alpha')], entries as never), optionArmOf(entries as never), (() => []) as never), entries);
		const dense = src.slice(src.indexOf(`pub static ${tables[0]!.name}: &[Option<SiteId>] = &[`));
		const cells = dense.slice(dense.indexOf('\n') + 1, dense.indexOf('];')).split(',').map((c) => c.trim()).filter(Boolean);
		expect(cells).toHaveLength(301);
		expect(cells[200]).toBe(`Some(SiteId(${tables[0]!.rows[0]!.site}))`);
		expect(cells[300]).toBe(`Some(SiteId(${tables[0]!.rows[1]!.site}))`);
		expect(cells[250]).toBe('None');
		const missing = planRenderOptions([...sites, seat('nokind')], entries, makeSiteKindsNodeMap([...sites, seat('nokind')], entries as never), NO_JOINS, whitespaceText, undefined, 'rust');
		expect(() => seatTablesOf(missing)).toThrow(/nokind/);
	});

	it("exposes each site's admitted arms to the prepare walk", () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		const source = renderOptionsRs(plan, addresses, kindEntries);
		expect(source).toContain("pub fn allowed(site: SiteId) -> &'static [KindId] {\n    SPACING_SITES[site.index()].3\n}");
	});

	it("emits the grammar's declared indent unit into defaults(), and none when it declares none", () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		expect(renderOptionsRs({ ...plan, indent: '  ' }, addresses, kindEntries)).toContain('        indent: "  ".to_string(),\n');
		expect(renderOptionsRs({ ...plan, indent: '\t' }, addresses, kindEntries)).toContain('        indent: "\\t".to_string(),\n');
		expect(renderOptionsRs(plan, addresses, kindEntries)).not.toContain('indent: "');
	});

	it('emits the whitespace table with plain text and the depth ids', () => {
		const plan = planRenderOptions(sites, kindEntries, makeSiteKindsNodeMap(sites), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, makeSiteKindsNodeMap(sites), optionArmOf(kindEntries as never), (() => []) as never);
		const source = renderOptionsRs(plan, addresses, kindEntries);
		expect(source).toContain('        KindId(169) => "\\n",');
		expect(source).not.toContain('\\u{FDD2}');
		expect(source).toContain(
			'pub const WHITESPACE: ::sittir_core::render::WhitespaceTable = ::sittir_core::render::WhitespaceTable { text_of: spacing_text, indent: INDENT_KIND, dedent: DEDENT_KIND, leaf_edges: LEAF_EDGES, gaps: GAPS };'
		);
	});

	it('lists each kind\'s indent-capable sites in rule order for the resolver\'s depth walk', () => {
		const WHITESPACE = ['tight', 'space', 'newline', 'indent', 'dedent'].map((k) => ({ value: k, kind: k }));
		const entries = [...kindEntries, { kind: 'indent', member: 'Indent', id: 170 }, { kind: 'dedent', member: 'Dedent', id: 171 }];
		const depth = (slot: string, address: string): SitePreference => ({ kind: 'call_expression', slot, address, label: address, arms: WHITESPACE, defaultArm: 'tight', source: 'spacing', spacing: parseSpacingAddress(address)! });
		const plan = planRenderOptions([...sites, depth('rparen', 'rparen_before'), depth('lparen', 'lparen_after')], entries, makeSiteKindsNodeMap([...sites, depth('rparen', 'rparen_before'), depth('lparen', 'lparen_after')]), NO_JOINS, whitespaceText, undefined, 'rust');
		expect(plan.spacingSites.slice(0, 3).map((s) => s.fieldIdent)).toEqual(['lparen_before', 'lparen_after', 'rparen_before']);
		expect(plan.depthSites).toEqual([{ kind: 'call_expression', sites: [2, 1] }]);
		const addresses = deriveAddressTables([...sites, depth('rparen', 'rparen_before'), depth('lparen', 'lparen_after')], entries, makeSiteKindsNodeMap([...sites, depth('rparen', 'rparen_before'), depth('lparen', 'lparen_after')]), optionArmOf(entries as never), (() => []) as never);
		expect(renderOptionsRs(plan, addresses, entries)).toContain('    ("call_expression", &[SiteId(2), SiteId(1)]),');
	});
});

describe('an address that names one canonical path', () => {
	it('refuses a path two sites share', () => {
		const twins: SitePreference[] = ['block', '_block'].map((kind) => ({
			kind,
			slot: 'statements',
			address: 'statements_separator_space',
			label: 'empty_separator_space',
			arms: SPACING,
			defaultArm: 'newline',
			source: 'spacing'
		}));
		const plan = planRenderOptions(twins, kindEntries, makeSiteKindsNodeMap(twins, kindEntries as never), NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(twins, kindEntries, makeSiteKindsNodeMap(twins, kindEntries as never), optionArmOf(kindEntries as never), (() => []) as never);
		expect(() => renderOptionsRs(plan, addresses, kindEntries)).toThrow(/which is 2 sites/);
	});
});

describe('an address two positions of one kind share', () => {
	const twin = (extra: Partial<SitePreference> = {}): SitePreference => ({
		kind: 'block',
		slot: 'statements',
		address: 'statements_separator_space',
		label: 'empty_separator_space',
		arms: SPACING,
		defaultArm: 'newline',
		source: 'spacing',
		...extra
	});
	const printed = (sites: SitePreference[]) => {
		const nodeMap = makeSiteKindsNodeMap(sites, kindEntries as never);
		const plan = planRenderOptions(sites, kindEntries, nodeMap, NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, nodeMap, optionArmOf(kindEntries as never), (() => []) as never);
		return () => renderOptionsRs(plan, addresses, kindEntries);
	};

	it('is one option when the levels are identical', () => {
		const render = printed([twin(), twin()]);
		expect(render).not.toThrow();
	});

	it('is one option when the slots and labels differ but the levels and admitted arms do not', () => {
		const render = printed([twin(), twin({ slot: 'other', label: 'other_space' })]);
		expect(render).not.toThrow();
	});

	it('is refused when the admitted arms differ', () => {
		const render = printed([twin(), twin({ slot: 'other', label: 'other_space', defaultArm: 'space' })]);
		expect(render).toThrow(/option-address-sites|which is 2 sites/);
	});

	it('is refused when the levels differ', () => {
		const render = printed([twin(), twin({ kind: '_block' })]);
		expect(render).toThrow(/option-address-sites|which is 2 sites/);
	});
});

describe('a kind edge over a choice of tokens', () => {
	const entries = [...kindEntries, { kind: 'bracket', member: 'Bracket', id: 40 }];
	const seam = (address: string, extra: Partial<SitePreference> = {}): SitePreference => ({
		kind: 'bracket',
		slot: 'bracket',
		address,
		label: address,
		arms: SPACING,
		defaultArm: 'space',
		source: 'spacing',
		spacing: parseSpacingAddress(address)!,
		...extra
	});
	const armSites = [
		seam('bracket_before', { edgeLiterals: ['lparen', 'semi'], kindEdge: true }),
		seam('lparen_before', { slot: 'lparen', edgeArm: { kindId: 21 } }),
		seam('semi_before', { slot: 'semi', edgeArm: { kindId: 20 } })
	];
	const plan = planRenderOptions(armSites, entries, makeSiteKindsNodeMap(armSites, entries), NO_JOINS, whitespaceText, undefined, 'rust');

	it('keys its arm sites by the arm token\'s kind id under the kind\'s edge row', () => {
		const row = edgeSitesOf(plan)[0]!;
		const siteOf = (address: string) => plan.spacingSites.findIndex((site) => site.address === address);
		expect(row.kind).toBe(40);
		expect(row.before).toBe(siteOf('bracket_before'));
		expect(row.beforeArms).toEqual([
			{ arm: 21, site: siteOf('lparen_before') },
			{ arm: 20, site: siteOf('semi_before') }
		]);
		expect(row.afterArms).toEqual([]);
	});

	it('prints the arm tables in the edge row', () => {
		const text = renderOptionsRs(plan, deriveAddressTables(armSites, entries, makeSiteKindsNodeMap(armSites, entries), optionArmOf(entries as never), (() => []) as never), entries);
		expect(text).toMatch(/before_arms: &\[::sittir_core::options::ArmSite \{ arm: KindId\(21\), site: SiteId\(\d+\) \}, ::sittir_core::options::ArmSite \{ arm: KindId\(20\), site: SiteId\(\d+\) \}\], after_arms: &\[\]/);
	});

	it('refuses an arm token with no kind id', () => {
		const lost = [armSites[0]!, { ...armSites[1]!, spacing: { at: 'seam', token: 'unknown_token', side: 'before' } as const, edgeArm: {} }];
		const lostPlan = planRenderOptions(lost, entries, makeSiteKindsNodeMap(lost, entries), NO_JOINS, whitespaceText, undefined, 'rust');
		const refusal = (() => {
			try {
				edgeSitesOf(lostPlan);
			} catch (error) {
				return error;
			}
		})();
		expect(refusal).toBeInstanceOf(EmitHaltedError);
		expect((refusal as EmitHaltedError).blocking).toEqual([
			expect.objectContaining({ code: 'kind-id-literal-not-in-parser', ownerKind: lost[1]!.kind, details: { site: lost[1]!.address, token: 'unknown_token' } })
		]);
	});
});

describe('an address shared by an alias-site family', () => {
	const seated: Partial<SitePreference> = {
		address: 'statements_class_definition_after',
		label: 'class_definition_after',
		spacing: { at: 'seam', token: 'class_definition', side: 'after' },
		seat: { kind: 'class_definition', display: 'class_definition' }
	};

	const delimited: Partial<SitePreference> = {
		address: 'statements_delimiter',
		label: 'delimiter',
		arms: [{ value: 'Delimiter.Trailing' }],
		defaultArm: 'Delimiter.None',
		source: 'delimiter'
	};

	function aliasFamily(declared: boolean, extra: Partial<SitePreference> | ((kind: string) => Partial<SitePreference>) = {}) {
		const sites: SitePreference[] = ['first_block', 'second_block'].map((kind) => ({
			kind,
			slot: 'statements',
			address: 'statements_separator_space',
			label: 'empty_separator_space',
			arms: SPACING,
			defaultArm: 'newline',
			source: 'spacing',
			...(typeof extra === 'function' ? extra(kind) : extra)
		}));
		const { nodeMap, generatedIdTables } = displayFamilyNodeMap(
			[...sites, ...SPACING.map((arm) => ({ kind: arm.kind }))],
			['first_block', 'second_block'],
			'block',
			declared
		);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const plan = planRenderOptions(sites, kindEntries, nodeMap, NO_JOINS, whitespaceText, undefined, 'rust');
		const addresses = deriveAddressTables(sites, kindEntries, nodeMap, optionArmOf(kindEntries), new Map());
		return { plan, addresses, kindEntries };
	}

	it('is accepted when its sites are members of one display union', () => {
		const { plan, addresses, kindEntries } = aliasFamily(true);
		expect(() => renderOptionsRs(plan, addresses, kindEntries)).not.toThrow();
	});

	it('is still refused for a coincidental duplicate, when no display union names the sites', () => {
		const { plan, addresses, kindEntries } = aliasFamily(false);
		expect(() => renderOptionsRs(plan, addresses, kindEntries)).toThrow(/which is 2 sites/);
	});

	it("is accepted when its sites seat one kind under members of one display union, and lists each member's site", () => {
		const { plan, addresses, kindEntries } = aliasFamily(true, seated);
		const leaf = renderOptionsRs(plan, addresses, kindEntries)
			.split('\n')
			.find((line) => line.includes('AddressNode::Spacing { key: "after"'));
		expect(leaf?.match(/SiteRef \{ site: (\w+)/g)).toEqual(['SiteRef { site: SITE_FIRST_BLOCK_STATEMENTS_CLASS_DEFINITION_AFTER', 'SiteRef { site: SITE_SECOND_BLOCK_STATEMENTS_CLASS_DEFINITION_AFTER']);
	});

	it('is still refused for sites that seat one kind when no display union names their holders', () => {
		const { plan, addresses, kindEntries } = aliasFamily(false, seated);
		expect(() => renderOptionsRs(plan, addresses, kindEntries)).toThrow(/which is 2 sites/);
	});

	it("is accepted for delimiter sites of members of one display union, and lists each member's site", () => {
		const { plan, addresses, kindEntries } = aliasFamily(true, delimited);
		const leaf = renderOptionsRs(plan, addresses, kindEntries)
			.split('\n')
			.find((line) => line.includes('AddressNode::Delimiter { key: "delimiter"'));
		expect(leaf?.match(/SiteRef \{ site: (\w+)/g)).toEqual(['SiteRef { site: DELIM_FIRST_BLOCK_STATEMENTS', 'SiteRef { site: DELIM_SECOND_BLOCK_STATEMENTS']);
	});

	it('is still refused for delimiter sites when no display union names them', () => {
		const { plan, addresses, kindEntries } = aliasFamily(false, delimited);
		expect(() => renderOptionsRs(plan, addresses, kindEntries)).toThrow(/which is 2 sites/);
	});

	it('is still refused for delimiter sites of one display union with different defaults', () => {
		const { plan, addresses, kindEntries } = aliasFamily(true, (kind) => (kind === 'first_block' ? delimited : { ...delimited, defaultArm: 'Delimiter.Trailing' }));
		expect(() => renderOptionsRs(plan, addresses, kindEntries)).toThrow(/which is 2 sites/);
	});
});
