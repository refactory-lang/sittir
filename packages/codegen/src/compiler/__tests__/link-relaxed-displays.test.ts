import { describe, it, expect } from 'vitest';
import { link } from '../link.ts';
import { makeAnnotations } from '../../dsl/annotations.ts';
import { canonicalRuleTree } from '../canonical-rules.ts';
import type { Rule } from '@semmetree/model/rule';
import type { RawGrammar } from '../types.ts';
import type { GeneratedIdEntry, GeneratedIdTables } from '../../dsl/symbol-table.ts';

function makeRaw(rules: Record<string, Rule<'evaluate'>>, overrides?: Partial<RawGrammar>): RawGrammar {
	return {
		name: 'test',
		fileTypes: [],
		rules,
		ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [],
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: [],
		...overrides
	};
}

function anonEntry(id: number, text: string): GeneratedIdEntry {
	return { id, parser: { cSymbol: `anon_sym_${id}`, parserName: text, symbolName: text, literalText: text, anon: true, aux: false, alias: false, hidden: false } };
}
function aliasEntry(id: number, name: string): GeneratedIdEntry {
	return { id, parser: { cSymbol: `alias_sym_${id}`, parserName: name, symbolName: name, anon: false, aux: false, alias: false, hidden: false } };
}
const idTables: GeneratedIdTables = { fieldIds: new Map(), folds: new Map(),
	kindIds: { for: anonEntry(5, 'for'), while: anonEntry(6, 'while'), property_name: aliasEntry(7, 'property_name'), statement_name: aliasEntry(8, 'statement_name') },
	sourceArtifact: 'test', parser: null
};

const alias = (value: string, content: Rule<'evaluate'>): Rule<'evaluate'> => ({ type: 'ALIAS', named: true, value, content }) as Rule<'evaluate'>;
const str = (value: string): Rule<'evaluate'> => ({ type: 'STRING', value }) as Rule<'evaluate'>;
const sym = (name: string): Rule<'evaluate'> => ({ type: 'SYMBOL', name }) as Rule<'evaluate'>;

describe('link fixed names of the word', () => {
	it('reads a fixed reserved word as the word without relaxing it for the word anywhere else', () => {
		const linked = link(
			makeRaw(
				{
					fixed: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: alias('identifier', str('for')) }, str('(')] } as Rule<'evaluate'>,
					plain: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: sym('identifier') }, str('(')] } as Rule<'evaluate'>,
					keywords: { type: 'CHOICE', members: [str('for'), str('(')] } as Rule<'evaluate'>,
					identifier: { type: 'PATTERN', value: '[a-z]+' } as Rule<'evaluate'>
				},
				{ word: 'identifier', reserved: { global: [str('for')] } as never }
			),
			{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier') } } }
		);
		expect(linked.fixedNameLiterals).toEqual({ identifier: ['for'] });
		expect(JSON.stringify(linked.rules)).not.toContain('relaxedKeywords');
	});
});

describe('link word arms', () => {
	it('reads a token shown as the word as the word, where each of its texts is one of the word’s, and dissolves the rules that hold nothing else', () => {
		const tokens = (pattern: string) =>
			link(
				makeRaw(
					{
						root: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: sym('_name') }, { type: 'FIELD', name: 'base', content: { type: 'CHOICE', members: [alias('identifier', sym('_upper')), sym('identifier')] } }, str('(')] } as Rule<'evaluate'>,
						_name: { type: 'CHOICE', members: [sym('_plain'), alias('identifier', sym('_upper'))] } as Rule<'evaluate'>,
						_plain: { type: 'CHOICE', members: [sym('identifier'), alias('identifier', str('for'))] } as Rule<'evaluate'>,
						_upper: { type: 'TOKEN', content: { type: 'PATTERN', value: pattern } } as Rule<'evaluate'>,
						identifier: { type: 'PATTERN', value: '[A-Za-z]+' } as Rule<'evaluate'>
					},
					{ word: 'identifier', wordMatcher: /^[A-Za-z]+$/, reserved: { global: [str('while')], base: [sym('_upper')] } as never }
				),
				{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier'), root: aliasEntry(11, 'root'), _upper: { ...aliasEntry(12, '_upper'), parser: { ...aliasEntry(12, '_upper').parser, hidden: true } } } } as GeneratedIdTables }
			);
		const contents = (linked: ReturnType<typeof link>): unknown[] => (linked.rules.root as unknown as { members: { content: unknown }[] }).members.slice(0, 2).map(({ content }) => content);
		const upper = tokens('[A-Z]+');
		expect(contents(upper)).toMatchObject([{ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['for'], relaxedTokens: ['_upper'] }, { type: 'SYMBOL', name: 'identifier', relaxedTokens: ['_upper'] }]);
		expect(Object.keys(upper.rules)).toEqual(expect.arrayContaining(['root', '_upper', 'identifier']));
		expect(upper.rules).not.toHaveProperty('_plain');
		expect(upper.rules).not.toHaveProperty('_name');
		const apart = tokens('[A-Z]+[0-9]');
		expect(contents(apart)[1]).toMatchObject({ type: 'CHOICE' });
	});

	it('leaves a token shown as the word alone where the word itself is not taken, so the site keeps the token\u2019s own texts', () => {
		const upper = alias('identifier', sym('_upper'));
		const linked = link(
			makeRaw(
				{
					root: {
						type: 'SEQ',
						members: [
							{ type: 'FIELD', name: 'whole', content: upper },
							{ type: 'FIELD', name: 'other', content: { type: 'CHOICE', members: [upper, str('(')] } },
							{ type: 'FIELD', name: 'named', content: sym('_only_upper') },
							{ type: 'FIELD', name: 'either', content: { type: 'CHOICE', members: [sym('_only_upper'), sym('identifier')] } },
							{ type: 'FIELD', name: 'word', content: { type: 'CHOICE', members: [upper, sym('identifier')] } }
						]
					} as Rule<'evaluate'>,
					_only_upper: upper,
					_upper: { type: 'TOKEN', content: { type: 'PATTERN', value: '[A-Z]+' } } as Rule<'evaluate'>,
					identifier: { type: 'PATTERN', value: '[A-Za-z]+' } as Rule<'evaluate'>
				},
				{ word: 'identifier', wordMatcher: /^[A-Za-z]+$/ }
			),
			{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier'), root: aliasEntry(11, 'root'), _upper: { ...aliasEntry(12, '_upper'), parser: { ...aliasEntry(12, '_upper').parser, hidden: true } } } } as GeneratedIdTables }
		);
		const fields = Object.fromEntries((linked.rules.root as unknown as { members: { name: string; content: unknown }[] }).members.map(({ name, content }) => [name, content]));
		const word = { type: 'SYMBOL', name: 'identifier', relaxedTokens: ['_upper'] };
		for (const site of ['word', 'either']) expect(fields[site], site).toMatchObject(word);
		for (const site of ['whole', 'other', 'named']) expect(JSON.stringify(fields[site]), site).not.toContain('relaxedTokens');
		expect(fields.whole).toMatchObject({ type: 'ALIAS', value: 'identifier', content: { type: 'SYMBOL', name: '_upper' } });
	});

	it('collapses the word and its relaxed keywords into one reference that holds them and the site\'s reserved wordset', () => {
		const arms = { type: 'CHOICE', members: [sym('identifier'), alias('identifier', str('for')), alias('identifier', str('while'))] };
		const site = canonicalRuleTree({ type: 'RESERVED', context_name: 'properties', content: arms } as never);
		const linked = link(
			makeRaw(
				{
					member: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: site }, str('('), sym('plain')] } as Rule<'evaluate'>,
					plain: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: sym('identifier') }, str('(')] } as Rule<'evaluate'>,
					identifier: { type: 'PATTERN', value: '[a-z]+' } as Rule<'evaluate'>
				},
				{ word: 'identifier', reserved: { global: [str('for')], properties: [] } as never }
			),
			{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier') } } }
		);
		const fieldContent = (kind: string): unknown => (linked.rules[kind] as unknown as { members: { content: unknown }[] }).members[0]!.content;
		expect(fieldContent('member')).toMatchObject({ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['for', 'while'], reservedWordsets: ['properties'] });
		expect(fieldContent('plain')).toMatchObject({ type: 'SYMBOL', name: 'identifier', reservedWordsets: ['global'] });
		expect(fieldContent('plain')).not.toHaveProperty('relaxedKeywords');
	});

	it('keeps the arm that is the word, with its label and default, whichever order the arms come in', () => {
		const labelled = { ...sym('identifier'), annotations: makeAnnotations({ variant: 'identifier', variantOf: 'member', default: true, definedBy: 'override' }) } as Rule<'evaluate'>;
		const other = { ...alias('identifier', str('for')), annotations: makeAnnotations({ variant: 'other', variantOf: 'member', definedBy: 'override' }) } as Rule<'evaluate'>;
		for (const members of [[other, labelled], [labelled, other]]) {
			const linked = link(
				makeRaw(
					{
						member: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: { type: 'CHOICE', members } }, str('(')] } as Rule<'evaluate'>,
						identifier: { type: 'PATTERN', value: '[a-z]+' } as Rule<'evaluate'>
					},
					{ word: 'identifier', reserved: { global: [str('for')] } as never }
				),
				{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier') } } }
			);
			const content = (linked.rules['member'] as unknown as { members: { content: unknown }[] }).members[0]!.content;
			expect(content).toMatchObject({ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['for'], annotations: { variant: 'identifier', default: true } });
		}
	});

	it('carries the label and default of a relaxation-site arm onto the bare word reference that is kept', () => {
		const bare = sym('identifier');
		const helper = { ...sym('_keyword_identifier'), annotations: makeAnnotations({ variant: 'identifier', variantOf: 'member', default: true, definedBy: 'override' }) } as Rule<'evaluate'>;
		for (const members of [[bare, helper], [helper, bare]]) {
			const linked = link(
				makeRaw(
					{
						member: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: { type: 'CHOICE', members } }, str('(')] } as Rule<'evaluate'>,
						_keyword_identifier: alias('identifier', str('for')),
						identifier: { type: 'PATTERN', value: '[a-z]+' } as Rule<'evaluate'>
					},
					{ word: 'identifier', reserved: { global: [str('for')] } as never }
				),
				{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier') } } }
			);
			const content = (linked.rules['member'] as unknown as { members: { content: unknown }[] }).members[0]!.content;
			expect(content).toMatchObject({ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['for'], annotations: { variant: 'identifier', variantOf: 'member', default: true } });
		}
	});

	const linkWordSite = (rules: Record<string, Rule<'evaluate'>>) =>
		link(
			makeRaw(
				{ ...rules, identifier: { type: 'PATTERN', value: '[a-z]+' } as Rule<'evaluate'> },
				{ word: 'identifier', reserved: { global: [str('for')], properties: [] } as never }
			),
			{ generatedIdTables: { ...idTables, kindIds: { ...idTables.kindIds, '(': anonEntry(9, '('), identifier: aliasEntry(10, 'identifier') } } }
		);
	const nameContent = (linked: ReturnType<typeof link>): unknown => (linked.rules['member'] as unknown as { members: { content: { members: unknown[] } }[] }).members[0]!.content.members[0];

	it('keeps the reserved wordset a relaxation alias carries when it becomes the word reference', () => {
		const relaxed = { ...alias('identifier', str('while')), reservedWordsets: ['properties'] } as Rule<'evaluate'>;
		const linked = linkWordSite({ member: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: { type: 'CHOICE', members: [relaxed, str('(')] } }, str('(')] } as Rule<'evaluate'> });
		expect(nameContent(linked)).toMatchObject({ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['while'], reservedWordsets: ['properties'] });
	});

	it('keeps the reserved wordset a dissolved helper body carries when the reference has none', () => {
		const body = { ...alias('identifier', str('while')), reservedWordsets: ['properties'] } as Rule<'evaluate'>;
		const linked = linkWordSite({
			member: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: { type: 'CHOICE', members: [sym('_keyword_identifier'), str('(')] } }, str('(')] } as Rule<'evaluate'>,
			_keyword_identifier: body
		});
		expect(nameContent(linked)).toMatchObject({ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['while'], reservedWordsets: ['properties'] });
	});

	const labelled = (rule: Rule<'evaluate'>, variant: string, definedBy: 'override' | 'enrich'): Rule<'evaluate'> =>
		({ ...rule, annotations: makeAnnotations({ variant, variantOf: 'member', definedBy }) }) as Rule<'evaluate'>;
	const survivor = (members: Rule<'evaluate'>[], helpers: Record<string, Rule<'evaluate'>>): unknown => {
		const linked = linkWordSite({
			member: { type: 'SEQ', members: [{ type: 'FIELD', name: 'name', content: { type: 'CHOICE', members: [...members, str('(')] } }, str('(')] } as Rule<'evaluate'>,
			...helpers
		});
		return (linked.rules['member'] as unknown as { members: { content: { members: unknown[] } }[] }).members[0]!.content.members[0];
	};

	it('keeps the label that names the word whichever order two relaxed helpers come in', () => {
		const helpers = { _for_helper: alias('identifier', str('for')), _while_helper: alias('identifier', str('while')) };
		const named = labelled(sym('_while_helper'), 'identifier', 'enrich');
		const other = labelled(sym('_for_helper'), 'for', 'override');
		for (const members of [[other, named], [named, other]]) {
			expect(survivor(members, helpers)).toMatchObject({ type: 'SYMBOL', name: 'identifier', annotations: { variant: 'identifier', definedBy: 'enrich' } });
		}
	});

	it('takes the first labelled arm in grammar order when none is labelled for the word', () => {
		const helpers = { _for_helper: alias('identifier', str('for')), _while_helper: alias('identifier', str('while')) };
		const first = labelled(sym('_for_helper'), 'for', 'override');
		const second = labelled(sym('_while_helper'), 'while', 'override');
		expect(survivor([first, second], helpers)).toMatchObject({ annotations: { variant: 'for' } });
		expect(survivor([second, first], helpers)).toMatchObject({ annotations: { variant: 'while' } });
	});

	it('keeps the label of a direct relaxed alias through the rewrite to the word reference', () => {
		const direct = labelled(alias('identifier', str('while')), 'keyword', 'override');
		expect(survivor([direct], {})).toMatchObject({ type: 'SYMBOL', name: 'identifier', relaxedKeywords: ['while'], annotations: { variant: 'keyword', variantOf: 'member', definedBy: 'override' } });
	});

	it('keeps the reserved wordset declared last among its duplicates, as the parser does, in either arm order', () => {
		const under = (name: string): Rule<'evaluate'> => ({ ...sym('identifier'), reservedWordsets: [name] }) as Rule<'evaluate'>;
		for (const members of [[under('global'), under('properties')], [under('properties'), under('global')]]) {
			expect(survivor(members, {})).toMatchObject({ type: 'SYMBOL', name: 'identifier', reservedWordsets: ['properties'] });
		}
	});
});
