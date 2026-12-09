import { describe, it, expect } from 'vitest';
import { link } from '../link.ts';
import { makeAnnotations } from '../../dsl/annotations.ts';
import { canonicalRuleTree } from '../canonical-rules.ts';
import type { Rule } from '../../types/rule.ts';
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
});
