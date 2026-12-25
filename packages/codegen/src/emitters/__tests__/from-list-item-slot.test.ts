import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { AssembledList, canonicalSeparatedListField, storageNodeOf, type AssembledNonterminal } from '../../compiler/model/node-map.ts';

const grammarOf = (item: string): { extras: string; supertypes: string; rules: string } => ({
	extras: '/\\s/',
	supertypes: '$._grouped, $._bagged',
	rules: [
		'source: ($) => repeat($.holder)',
		'holder: ($) => choice($.assigned, $.boxed)',
		"assigned: ($) => seq('=', $.items)",
		"boxed: ($) => seq('@', $.box)",
		`box: ($) => seq('(', ${item}, ')')`,
		`items: ($) => seq(${item}, repeat(seq(',', ${item})), optional(','))`,
		"group: ($) => seq('{', optional(field('held', $.items)), '}')",
		"bag: ($) => seq('<', optional($.items), '>')",
		"pair: ($) => seq($.word, ':', $.word)",
		'_grouped: ($) => choice($.pair, $.group)',
		'_bagged: ($) => choice($.pair, $.bag)',
		'word: () => /[a-z]+/'
	].join(', ')
});

const emittedFor = async (item: string, stamp: (slot: AssembledNonterminal) => void = () => {}): Promise<string> => {
	const raw = await evaluateTempGrammar(grammarOf(item), '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const list = storageNodeOf(nodeMap.nodes.get('items')!);
	if (!(list instanceof AssembledList)) throw new Error(`items assembles as ${list.modelType}, not as a list`);
	stamp(canonicalSeparatedListField(list));
	return emitFrom({ grammar: 'demo', nodeMap, generatedIdTables });
};

const callIn = (emitted: string, builder: string, resolver: string): string => {
	const start = emitted.indexOf(`export function ${builder}(`);
	const at = emitted.indexOf(resolver, start);
	if (start < 0 || at < 0) throw new Error(`the fixture emits no ${resolver} in ${builder}`);
	return emitted.slice(at, emitted.indexOf('\n', at));
};

const itemResolverOf = async (item: string, stamp?: (slot: AssembledNonterminal) => void): Promise<string> => callIn(await emittedFor(item, stamp), 'coerceToItems', '_resolveMany<');

const DEFAULT_GROUP = '{ ...$.group, annotations: { default: true } }';

describe('a loose list item resolves as a value of the list slot', () => {
	it('a bare array builds the list kind the grammar names the default', async () => {
		expect(await itemResolverOf(`choice($.word, ${DEFAULT_GROUP}, $.bag)`)).toMatch(/\(els, _K\d+, _K\d+, "group"[,)]/);
	}, 120_000);

	it('a bare array builds no list kind the grammar does not name the default, not even the only one', async () => {
		expect(await itemResolverOf('choice($.word, $.group)')).toMatch(/\(els, _K\d+, _K\d+(?:, undefined)*(?:, RawBuilders\.place\w+)?(?:, "group")?\)/);
		expect(await itemResolverOf('choice($.word, $.group, $.bag)')).toMatch(/\(els, _K\d+, _K\d+(?:, undefined)*(?:, RawBuilders\.place\w+)?\)/);
		expect(await itemResolverOf('choice($.word, $._grouped)')).toMatch(/\(els, _K\d+, \w+(?:, undefined)*(?:, RawBuilders\.place\w+)?\)/);
	}, 120_000);

	it('a list whose items are words or a fixed token reads the token by its text and any other text as a word', async () => {
		const emitted = await emittedFor("choice($.word, '_', $.group)");
		const items = emitted.slice(emitted.indexOf('export function coerceToItems('), emitted.indexOf('\n}', emitted.indexOf('export function coerceToItems(')));
		expect(items).toMatch(/_keywordOf\(_e, \[\["_", TSKindId\.Underscore\] as const\]\) \?\? .*_resolveOne<T\.Word \| /);
	}, 120_000);

	it('a bare array builds nothing where the slot admits no list kind', async () => {
		expect(await itemResolverOf('choice($.word, $.pair)')).toMatch(/\(els, _K\d+, _K\d+(?:, undefined)*(?:, RawBuilders\.place\w+)?\)/);
	}, 120_000);

	it('a word is checked against the words the slot refuses, and the refusal names the slot', async () => {
		const call = await itemResolverOf('choice($.word, $.pair)', (slot) => void (slot.reservedWords = ['if']));
		expect(call).toMatch(/\(els, _K\d+, _K\d+, undefined, _S\d+, "Items\.items"\)/);
	}, 120_000);
});

describe('a compound slot that ends a wrapper chain', () => {
	const contentResolverOf = async (item: string): Promise<string> => callIn(await emittedFor(item), 'resolveBox_content', '_resolveOne<');

	it('a bare array builds the list kind the grammar names the default', async () => {
		expect(await contentResolverOf(`choice($.word, ${DEFAULT_GROUP})`)).toMatch(/\(value, _K\d+, _K\d+, "group"[,)]/);
	}, 120_000);

	it('a bare array builds no list kind the grammar does not name the default', async () => {
		expect(await contentResolverOf('choice($.word, $.group)')).toMatch(/\(value, _K\d+, _K\d+(?:, undefined)*(?:, RawBuilders\.place\w+)?(?:, "group")?\)/);
	}, 120_000);
});
