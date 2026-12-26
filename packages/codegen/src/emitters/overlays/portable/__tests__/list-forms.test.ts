import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { emitPortable } from '../index.ts';

const PATH = 'expression.lambda';
const PARAMETER = 'declaration.parameter';
const CLAIMS = [
	`(lambda) @${PATH}`,
	'(lambda parameters: (word) @parameters)',
	'(lambda parameters: (names name: (_)* @parameters))',
	'(lambda parameters: (typed parameter: (_)* @parameters))',
	'(lambda body: (_) @body)',
	`(parameter) @${PARAMETER}`,
	'(parameter type: (_) @type)',
	'(parameter name: (_) @name)'
];
const VOCABULARY = declaredVocabulary({ [PATH]: { parameters: { arity: 'either' }, body: false }, [PARAMETER]: { type: false, name: false } });

const NAMES = "seq('(', field('name', $.word), repeat(seq(',', field('name', $.word))), ')')";
const TYPED = "seq('(', optional(seq(field('parameter', $.parameter), repeat(seq(',', field('parameter', $.parameter))))), ')')";

const emitted = async (names: string, typed: string) => {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat($.lambda)',
				"lambda: ($) => seq(field('parameters', choice($.word, $.names, $.typed)), '->', field('body', $.word))",
				`names: ($) => ${names}`,
				`typed: ($) => ${typed}`,
				"parameter: ($) => seq(field('type', $.word), field('name', $.word))",
				'word: () => /[a-z]+/'
			].join(', ')
		},
		''
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const id = (kind: string) => kindEntries.find((entry) => entry.kind === kind)!.id;
	const input = {
		grammar: 'g',
		bindings: await readBindings(CLAIMS.join('\n')),
		model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: VOCABULARY
	};
	const { text, diagnostics } = emitThroughPin('src/portable/build.ts', emitPortable(input, nodeMap, kindEntries, new Map()).emit);
	const start = text!.indexOf(`const expression_lambda$${id('lambda')} = `);
	return { id, diagnostics, build: text!.slice(start, text!.indexOf('\n};', start)) };
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('two forms of an arm that each hold a list in one slot', () => {
	it('are told apart by what the items are, an empty list going to the form that may hold none', async () => {
		const { id, diagnostics, build } = await emitted(NAMES, TYPED);
		expect(diagnostics).toEqual([]);
		const isParameter = `sitsIn(item, ['${PARAMETER}'], [${id('parameter')}])`;
		const conditionBefore = (builder: string): string => {
			const lines = build.slice(0, build.indexOf(`b.${builder}(`)).split('\n');
			return lines.findLast((line) => line.trimStart().startsWith('if ('))!;
		};
		expect(conditionBefore('names')).toContain(`listed(input.parameters) && input.parameters.length > 0 && input.parameters.every((item) => !${isParameter})`);
		expect(conditionBefore('names')).not.toContain('input.parameters === undefined');
		expect(conditionBefore('typed')).toContain(`listed(input.parameters) && input.parameters.every((item) => ${isParameter})`);
	}, 150_000);

	it.each([
		['both may hold no item', "seq('(', optional(seq(field('name', $.word), repeat(seq(',', field('name', $.word))))), ')')", TYPED],
		['both take the same items', NAMES, "seq('[', field('parameter', $.word), repeat(seq(',', field('parameter', $.word))), ']')"]
	])('are reported while generating when %s', async (_, names, typed) => {
		const { diagnostics } = await emitted(names, typed);
		expect(diagnostics.map(({ message }) => message)).toEqual([expect.stringContaining('builds parameters through more than one form')]);
	}, 150_000);
});
