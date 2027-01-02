import { describe, expect, it } from 'vitest';
import type { FieldRename } from '../../dsl/bind.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY } from '../../__tests__/helpers/vocabulary.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { deriveGrammarBindings, readBindings, resolveRoutes } from '../index.ts';
import { slotModelOf } from '../input.ts';
import { holdsChildTests } from '../routes.ts';

const UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat(choice($.holder, $.dotted))',
		"holder: ($) => seq('h', $.dotted)",
		"dotted: ($) => seq(field('object', choice($.word, $.dotted)), '.', field('property', choice($.word, alias('default', $.word))))",
		'word: () => /[a-z]+/'
	].join(', ')
};

const modelHolding = async (held: string, narrowed = '') => {
	const raw = await evaluateTempGrammar(UPSTREAM, held === '' ? '' : `rules: { holder: ($) => seq('h', field('name', ${held}))${narrowed} }`);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	return { raw, model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw) };
};

const renamesWith = async (held: string): Promise<readonly FieldRename[]> => {
	const { raw, model } = await modelHolding(held);
	const facts = await readBindings('(dotted) @identifier.qualified\n(dotted object: (_) @qualifier property: (_) @name)\n');
	const routes = resolveRoutes({ grammar: 'demo', bindings: facts, model, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY });
	const { report } = deriveGrammarBindings({ file: 'x', facts, base: raw, layerRules: raw.rules, wordMatcher: undefined, vocabSlots: new Map(), naming: { shortened: new Set(), subNamespaces: new Set() }, routes, model });
	return report.fieldRenames;
};

const SOURCE = [
	{ owner: 'dotted', from: 'object', to: 'qualifier' },
	{ owner: 'dotted', from: 'property', to: 'name' }
];
const PLAIN = "replace(replace(copy('dotted'), 'object:', choice($.word, copy('dotted'))), 'property:', $.word)";

describe('a field the bindings rename on a kind', () => {
	it('is renamed on that kind alone when nothing copies it', async () => {
		expect(await renamesWith('')).toEqual(SOURCE);
	});

	it('is renamed on a copy shown as the kind too, since both read as one kind', async () => {
		const copied = SOURCE.map((rename) => ({ ...rename, owner: '_dotted_holder' }));
		const renames = await renamesWith(PLAIN);
		expect(renames).toHaveLength(4);
		expect(renames).toEqual(expect.arrayContaining([...SOURCE, ...copied]));
	});

	it('is left on a copy re-shown under a name of its own, which is its own kind', async () => {
		expect(await renamesWith(`alias(${PLAIN}, $.plain_dotted)`)).toEqual(SOURCE);
	});
});

describe('a claim that tests the kind of a child', () => {
	const NARROWED = ", _narrow: ($) => seq(field('object', $.word), '.', field('property', $.word))";

	it.each([
		['dotted', 'the kind a narrower rule in the slot is shown as', true],
		['word', 'another kind the slot takes', true],
		['holder', 'a kind the slot neither takes nor shows', false]
	])('by naming %s, %s: holds is %s', async (kind, _, expected) => {
		const { model } = await modelHolding('choice($.word, alias($._narrow, $.dotted))', NARROWED);
		expect(model.get('holder')!.slots.map((slot) => slot.kinds)).toEqual([['word', '_narrow']]);
		const { claims } = await readBindings(`(holder name: (${kind})) @expression.held`);
		expect(holdsChildTests(model, 'holder', claims[0]!)).toBe(expected);
	});
});

describe('the forms of a kind a merge shows', () => {
	const modelWith = async (rules: string, kinds: readonly string[]) => {
		const upstream = {
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.scoped, $.scoped_type, $.holder))',
				"scoped: ($) => seq(field('qualifier', $.word), '::', field('name', $.word))",
				"scoped_type: ($) => seq(field('qualifier', $.word), '::', field('name', $.type_word))",
				"holder: ($) => seq('h', $.scoped)",
				'word: () => /[a-z]+/',
				'type_word: () => /[A-Z][a-z]*/'
			].join(', ')
		};
		const raw = await evaluateTempGrammar(upstream, `rules: { ${rules} }`, { bindings: `edits: { scoped: { '.': merge('path', ${JSON.stringify(kinds)}) } }` });
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		const folded = nodeMap.nodes.get('path')?.foldedKinds?.map(({ kind }) => kind);
		return { folded, forms: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw).get('path')?.subtypes };
	};

	it('are the kinds it merges, not the copies shown as one of them', async () => {
		expect(await modelWith("holder: ($) => seq('h', field('path', copy('scoped')))", ['scoped', 'scoped_type'])).toEqual({
			folded: ['scoped', 'scoped_type', '_scoped_holder'],
			forms: ['scoped', 'scoped_type']
		});
	});

	it('include a copy the merge itself names, folded once', async () => {
		expect(await modelWith("holder: ($) => seq('h', field('path', $.scoped_held)), scoped_held: () => copy('scoped', { name: 'scoped_held' })", ['scoped', 'scoped_type', 'scoped_held'])).toEqual({
			folded: ['scoped', 'scoped_type', 'scoped_held'],
			forms: ['scoped', 'scoped_held', 'scoped_type']
		});
	});
});
