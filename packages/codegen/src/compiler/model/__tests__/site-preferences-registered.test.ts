import type { GeneratedKindEntry } from '../../../dsl/symbol-table.ts';
import { describe, expect, it } from 'vitest';
import type { RenderRule } from '@semmetree/model/rule';
import { AssembledBranch, AssembledNonterminal, stampConfigFacts, type AssembledNode, type NodeOrTerminal } from '../node-map.ts';
import { makeNodeMapWith, withGeneratedIdTablesFixture, withParseName } from '../../../__tests__/helpers/node-map-fixtures.ts';
import { collectSitePreferences, registerOptions, undeclaredSeparatorSites } from '../site-preferences.ts';
import { preference } from '../../../dsl/primitives/preference.ts';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';
import { computeNodeSCC } from '../../scc.ts';
import { resolveRenderRules, whitespaceTextOf } from '../render-rules.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';
import { collectKindEntries } from '../kind-discriminant.ts';
import { stampStaticSpacing } from '../../../emitters/templates.ts';
import { buildUnsurfacedNodeMap } from '../../../__tests__/helpers/synth-node-map.ts';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';

const rule = { type: 'SEQ', members: [] } as unknown as RenderRule;

const slot = (fieldName: string, values: readonly NodeOrTerminal[]): AssembledNonterminal =>
	new AssembledNonterminal({ fieldName, values: withParseName(fieldName, values), hasTrailingDelimiter: false, hasLeadingDelimiter: false, sourceRuleIds: [] });

const text = (value: string): NodeOrTerminal => ({ kind: 'terminal', value, multiplicity: 'single' }) as unknown as NodeOrTerminal;

function hexNodeMap(kindEntries: readonly GeneratedKindEntry[]) {
	const prefix = slot('prefix', [text('0x'), text('0X')]);
	const content = slot('content', [{ kind: 'terminal', multiplicity: 'single' } as unknown as NodeOrTerminal]);
	const nodes = new Map<string, AssembledNode>([['hex', new AssembledBranch('hex', rule, rule, { kindEntries, slots: [prefix, content] })]]);
	return { nodeMap: makeNodeMapWith(nodes), prefix, content, hex: nodes.get('hex') as AssembledBranch };
}

describe('registerOptions — spelling sites', () => {
	it('a declared spelling stamps its slot with the default arm and leaves no native site', () => {
		const { nodeMap, prefix } = withGeneratedIdTablesFixture(hexNodeMap);
		const config = { nodeMap, kindEntries: [], options: { hex: { 'prefix:': preference('0X') } } as never };
		registerOptions(config);
		expect(collectSitePreferences(config)).toEqual([]);
		expect(prefix.registeredOption).toBe('spelling');
		expect(prefix.optionDefaultArm).toBe('0X');
	});

	it('a registered slot leaves the config slots, so the other slot is the sole slot', () => {
		const { nodeMap, hex, content } = withGeneratedIdTablesFixture(hexNodeMap);
		expect(hex.soleSlot).toBeUndefined();
		registerOptions({ nodeMap, kindEntries: [], options: { hex: { 'prefix:': preference('0x') } } as never });
		stampConfigFacts(nodeMap.nodes.values());
		expect(hex.configSlots).toEqual([content]);
		expect(hex.soleSlot).toBe(content);
		expect(hex.slots).toHaveLength(2);
	});

	it('an arm the slot does not admit is refused', () => {
		const { nodeMap } = withGeneratedIdTablesFixture(hexNodeMap);
		expect(() =>
			registerOptions({ nodeMap, kindEntries: [], options: { hex: { 'prefix:': preference('0q') } } as never })
		).toThrow(/which no site it names admits \(0x, 0X\)/);
	});

	it('emit reads the registration and stamps none of its own', () => {
		const { nodeMap, prefix } = withGeneratedIdTablesFixture(hexNodeMap);
		const collect = () => collectSitePreferences({ nodeMap, kindEntries: [], options: { hex: { 'prefix:': preference('0X') } } as never });
		expect(collect).toThrow(/compile resolved 'undefined'/);
		expect(prefix.registeredOption).toBeUndefined();
		expect(prefix.optionDefaultArm).toBeUndefined();
	});

	it('the undeclared separator check registers nothing', () => {
		const { nodeMap, prefix } = withGeneratedIdTablesFixture(hexNodeMap);
		undeclaredSeparatorSites({ nodeMap, kindEntries: [], options: { hex: { 'prefix:': preference('0X') } } as never });
		expect(prefix.registeredOption).toBeUndefined();
	});

	it('a plain choice site registers its slot as choice-mode, not spelling', () => {
		const rule = { type: 'SEQ', members: [] } as unknown as RenderRule;
		const kindText = (v: string): NodeOrTerminal => ({ kind: 'terminal', value: v, multiplicity: 'single' }) as unknown as NodeOrTerminal;
		const terminator = new AssembledNonterminal({
			fieldName: 'terminator',
			values: withParseName('terminator', [kindText(';'), kindText(':')]),
			hasTrailingDelimiter: false,
			hasLeadingDelimiter: false,
			sourceRuleIds: []
		});
		const kindEntries = [
			{ kind: 'statement', member: 'Statement', id: 1 },
			{ kind: 'semi', member: 'Semi', id: 2, symbolName: ';', literalText: ';', anon: true },
			{ kind: 'colon', member: 'Colon', id: 3, symbolName: ':', literalText: ':', anon: true }
		];
		const nodes = new Map<string, AssembledNode>([
			['statement', new AssembledBranch('statement', rule, rule, { kindEntries, slots: [terminator] })]
		]);
		const nodeMap = makeNodeMapWith(nodes);
		registerOptions({ nodeMap, kindEntries, options: { statement: { 'terminator:': preference(';') } } as never });
		expect(terminator.registeredOption).toBe('choice');
		expect(terminator.optionDefaultArm).toBe(';');
	});
});

const collectFor = async (rules: readonly string[], options: string) => {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: rules.join(', ') }, options);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	nodeMap.scc = computeNodeSCC(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const rulesConfig = { nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) };
	const renderRules = resolveRenderRules(rulesConfig, (spaced) => stampStaticSpacing(nodeMap, 'demo', spaced, kindEntries, NO_JOINS)).seamed;
	return () => collectSitePreferences({ nodeMap, kindEntries, renderRules, options: raw.options });
};

describe('collectSitePreferences — a declaration naming an option and a spacing site', () => {
	const RULES = [
		'source: ($) => repeat(choice($.a, $.b))',
		"a: ($) => seq($.identifier, field('end', choice($.semi, $.bang)))",
		"b: ($) => seq($.identifier, field('end', choice('.', '?')))",
		"semi: () => ';'",
		"bang: () => '!'",
		'identifier: () => /[a-z]+/'
	];
	const collectWith = (options: string) => collectFor(RULES, options);

	it('is refused, since the option is registered before spacing sites exist', async () => {
		const collect = await collectWith("options: { _: { 'end:': preference('semi') }, b: { 'end:/before': preference('tight'), 'end:/after': preference('space') } }");
		expect(collect).toThrow(/'_\/end:' names both the option a\.end and the spacing site b end_/);
	});

	it('is accepted when it names the option alone', async () => {
		const collect = await collectWith("options: { a: { 'end:': preference('semi') } }");
		expect(collect).not.toThrow();
	});
});

describe('collectSitePreferences — a registered slot of several spellings', () => {
	const RULES = ['source: ($) => repeat($.a)', "a: ($) => seq(field('sign', optional(choice('-', '+'))), $.identifier, ';')", 'identifier: () => /[a-z]+/'];

	it('names the option with its bare field, and the seam its field names with /after', async () => {
		const collect = await collectFor(RULES, "options: { a: { 'sign:': preference('blank'), 'sign:/after': preference('tight') } }");
		const declared = collect().filter((site) => site.kind === 'a' && site.origin === 'preference');
		expect(declared.map((site) => [site.address, site.source, site.defaultArm])).toEqual([
			['sign_after', 'spacing', 'tight'],
			['sign', 'choice', 'blank']
		]);
	});
});

describe('registerOptions — a choice whose arm holds content', () => {
	const RULES = {
		program: { type: REPEAT, content: { type: SYMBOL, name: 'member' } },
		member: {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'name', content: { type: SYMBOL, name: 'identifier' } },
				{ type: FIELD, name: 'type', content: { type: CHOICE, members: [{ type: SYMBOL, name: 'colon_type' }, { type: SYMBOL, name: 'optional_type' }] } },
				{ type: STRING, value: ';' }
			]
		},
		colon_type: { type: SEQ, members: [{ type: STRING, value: ':' }, { type: FIELD, name: 'type', content: { type: SYMBOL, name: 'identifier' } }] },
		optional_type: { type: SEQ, members: [{ type: STRING, value: '?:' }, { type: FIELD, name: 'type', content: { type: SYMBOL, name: 'identifier' } }] },
		identifier: { type: PATTERN, value: '[a-z]+' }
	} as never;
	const register = (arm: string) => {
		const { nodeMap, generatedIdTables } = buildUnsurfacedNodeMap(RULES);
		registerOptions({ nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables), options: { member: { 'type:': preference(arm) } } as never });
	};

	it('is refused, naming the slot and the arm that holds content', () => {
		expect(() => register('colon_type')).toThrow(/option-arm-holds-content: options: member\.type chooses colon_type, which holds content/);
	});
});
