import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { resolveModifiers, type VocabularySlot } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { REFUSED_PORTABLE_CODES } from '../../../../compiler/diagnostics/grammar-diagnostics.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { storageNodeOf, type AssembledSupertype } from '../../../../compiler/model/node-map.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const one: Partial<VocabularySlot> = {};
const PATHS = { 'declaration.variable': { value: one }, 'identifier.qualified': { qualifier: one, name: one }, identifier: {}, 'literal.number': {} };

async function emittedWith(second: 'word' | 'capital' | 'digits') {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			supertypes: '$.either',
			rules: [
				'source: ($) => repeat($.holder)',
				"holder: ($) => seq('h', field('held', $.either))",
				'either: ($) => choice($.first, $.other)',
				"first: ($) => seq(field('qualifier', $.word), '::', field('name', $.word))",
				`other: ($) => seq(field('qualifier', $.word), '::', field('name', $.${second}))`,
				'capital: () => /[A-Z][a-z]*/',
				'digits: () => /[0-9]+/'
			].join(', ')
		},
		'',
		{ bindings: "edits: { first: [{ '.': merge('path', ['first', 'other'], { first: 'First', other: 'Other' }) }] }" }
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const vocabulary = declaredVocabulary(PATHS);
	const parts = 'qualifier: (_) @qualifier name: (_) @name';
	const claims = ['(holder held: (_) @value) @declaration.variable', `(first ${parts}) @identifier.qualified`, `(other ${parts}) @identifier.qualified`, '(word) @identifier', '(capital) @identifier', '(digits) @literal.number'];
	const { map, pickDiagnostics } = emitPortable(
		{ grammar: 'g', bindings: resolveModifiers(await readBindings(claims.join('\n')), vocabulary, model), model, textTokens: new Set(), layoutSlots: [], vocabulary },
		nodeMap,
		collectKindEntries(nodeMap, generatedIdTables),
		new Map()
	);
	const { kinds, unmapped } = map!.exact.get('declaration.variable')!.get('value')!;
	return {
		held: (storageNodeOf(nodeMap.nodes.get('either')!) as AssembledSupertype).subtypes.length,
		value: { kinds, unmapped },
		undecided: pickDiagnostics.flatMap((diagnostic) => (diagnostic.code === 'portable-pick-undecided' ? [diagnostic.kinds] : []))
	};
}

const QUALIFIED = { kinds: ['identifier.qualified'], unmapped: [] };

describe('a supertype over two kinds of one fold', () => {
	it.each(['digits', 'capital'] as const)('takes the path at its holder for either kind, and stops generation, since no test picks between them: %s', async (second) => {
		expect(await emittedWith(second)).toEqual({ held: 2, value: QUALIFIED, undecided: [['first', 'other']] });
		expect(REFUSED_PORTABLE_CODES).toContain('portable-pick-undecided');
	});

	it('holds one of them where they hold the same', async () => {
		expect(await emittedWith('word')).toEqual({ held: 1, value: QUALIFIED, undecided: [] });
	});
});
