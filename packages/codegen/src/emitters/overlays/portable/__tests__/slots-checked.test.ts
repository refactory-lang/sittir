import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { resolveModifiers, type Vocabulary } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { REFUSED_PORTABLE_CODES } from '../../../../compiler/diagnostics/grammar-diagnostics.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable, type PortableOutputs } from '../index.ts';

const GRAMMAR = {
	extras: '/\\s/',
	rules: ['source: ($) => repeat($.marked)', "marked: ($) => seq(optional(field('mark', $.word)), field('of', $.item))", "item: ($) => seq(field('name', $.word), '=', field('value', $.word), ';')", 'word: () => /[a-z]+/'].join(', ')
};

describe("a path's slots against the vocabulary's", () => {
	let emit: (vocabulary: Vocabulary, ...claims: readonly string[]) => Promise<PortableOutputs>;

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		emit = async (vocabulary, ...claims) => {
			const text = ['(item) @declaration.variable', '(word) @identifier', ...claims].join('\n');
			return emitPortable({ grammar: 'g', bindings: resolveModifiers(await readBindings(text), vocabulary, model), model, textTokens: new Set(), layoutSlots: [], vocabulary }, nodeMap, kindEntries, new Map());
		};
	}, 120_000);

	const checked = ({ pickDiagnostics }: PortableOutputs) => pickDiagnostics.filter(({ code }) => code === 'portable-slot-undeclared' || code === 'portable-slot-unread');

	const claims = '(item name: (_) @name value: (_) @value)';
	const variable = (slots: Readonly<Record<string, boolean | { readonly optional: boolean }>>) => declaredVocabulary({ 'declaration.variable': slots, identifier: {} });
	const composing = (vocabulary: Vocabulary, left: string): Vocabulary => {
		const composed: Vocabulary = { ...vocabulary, slots: (path) => new Map([...vocabulary.slots(path)].filter(([name]) => name !== left)), composedAs: () => composed };
		return composed;
	};
	const undeclared = (slot: string, kind: string, line: number) => ({ code: 'portable-slot-undeclared', path: 'declaration.variable', kinds: [kind], slot, line });

	it('agree where each claims what the other declares', async () => {
		expect(checked(await emit(variable({ name: { optional: false }, value: false }), claims))).toEqual([]);
	});

	it('are refused where a claim reads one the vocabulary lacks, or one of a feature the language does not compose', async () => {
		expect(checked(await emit(variable({ name: false }), claims))).toEqual([undeclared('value', 'item', 1)]);
		expect(checked(await emit(composing(variable({ name: false, value: false }), 'value'), claims))).toEqual([undeclared('value', 'item', 1)]);
		expect(REFUSED_PORTABLE_CODES.has('portable-slot-undeclared')).toBe(true);
	});

	it('are refused where a wrapper gives its path one the vocabulary lacks, at the line of the wrapper', async () => {
		const wrapper = '(marked mark: (_) @label of: (_) @element)';
		expect(checked(await emit(variable({ name: false, value: false, label: false }), claims, wrapper))).toEqual([]);
		expect(checked(await emit(variable({ name: false, value: false }), claims, wrapper))).toEqual([undeclared('label', 'marked', 4)]);
	});

	it('are refused where nothing reads one the vocabulary requires, and not where its feature is left out or it is optional', async () => {
		const required = variable({ name: false, value: false, type: { optional: false } });
		expect(checked(await emit(required, claims))).toEqual([{ code: 'portable-slot-unread', path: 'declaration.variable', kinds: ['item'], slot: 'type', line: 1 }]);
		expect(checked(await emit(composing(required, 'type'), claims))).toEqual([]);
		expect(checked(await emit(variable({ name: false, value: false, type: false }), claims))).toEqual([]);
		expect(REFUSED_PORTABLE_CODES.has('portable-slot-unread')).toBe(true);
	});
});
