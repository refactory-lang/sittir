import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { resolveModifiers } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { REFUSED_PORTABLE_CODES } from '../../../../compiler/diagnostics/grammar-diagnostics.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable, type PortableOutputs } from '../index.ts';

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.item)',
		"item: ($) => seq(field('mark', optional(choice($.star, $.hash))), field('name', $.word), ';')",
		"star: ($) => seq('*', field('of', $.word))",
		"hash: ($) => seq('#', field('of', $.word))",
		'word: () => /[a-z]+/'
	].join(', ')
};

const VOCABULARY = declaredVocabulary({ 'declaration.variable': { name: false, marked: true }, 'expression.unary': { operand: false }, identifier: {} });

describe('a modifier its path reads', () => {
	let emit: (...claims: readonly string[]) => Promise<PortableOutputs>;

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		emit = async (...claims) => {
			const text = ['(item) @declaration.variable', '(item name: (_) @name)', '(word) @identifier', '(star of: (_) @operand) @expression.unary', '(hash of: (_) @operand) @expression.unary', ...claims].join('\n');
			return emitPortable({ grammar: 'g', bindings: resolveModifiers(await readBindings(text), VOCABULARY, model), model, textTokens: new Set(), layoutSlots: [], vocabulary: VOCABULARY }, nodeMap, kindEntries, new Map());
		};
	}, 120_000);

	const unwritten = ({ pickDiagnostics }: PortableOutputs) => pickDiagnostics.filter(({ code }) => code === 'portable-modifier-unwritten');

	it('is refused with the claim\'s line where no builder writes it, since it names a node of any text below another', async () => {
		expect(unwritten(await emit('(item mark: (star of: (word) @marked))', '(item mark: (hash) @dropped)'))).toEqual([{ code: 'portable-modifier-unwritten', path: 'declaration.variable', kinds: ['item'], slot: 'marked', line: 1 }]);
		expect(REFUSED_PORTABLE_CODES.has('portable-modifier-unwritten')).toBe(true);
	});

	it('is accepted where the builder has one thing to write for it', async () => {
		expect(unwritten(await emit('(item mark: (star) @marked)', '(item mark: (hash) @dropped)'))).toEqual([]);
	});
});
