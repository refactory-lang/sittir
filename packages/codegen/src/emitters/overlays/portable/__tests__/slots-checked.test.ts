import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { resolveModifiers, type Vocabulary, type VocabularySlot } from '../../../../bindings/vocabulary.ts';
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
	const variable = (slots: Readonly<Record<string, boolean | Partial<VocabularySlot>>>) => declaredVocabulary({ 'declaration.variable': slots, identifier: {} });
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

	it('are refused on the one claim that lacks a required slot, though another kind of the path or a wrapper reads it', async () => {
		const required = variable({ name: false, value: false, of: false, label: { optional: false } });
		const unread = { code: 'portable-slot-unread', path: 'declaration.variable', kinds: ['item'], slot: 'label', line: 1 };
		expect(checked(await emit(variable({ name: false, value: false, mark: false, of: { optional: false } }), claims, '(marked) @declaration.variable', '(marked of: (_) @of)'))).toEqual([{ ...unread, slot: 'of' }]);
		expect(checked(await emit(required, claims, '(marked mark: (_) @label of: (_) @element)'))).toEqual([unread]);
	});

	it('are refused where a claim reads a required slot from content the kind may lack', async () => {
		const marked = (label: Partial<VocabularySlot>) =>
			emit(declaredVocabulary({ 'declaration.variable': { name: false, value: false }, 'declaration.function': { of: { optional: false }, label }, identifier: {} }), claims, '(marked) @declaration.function', '(marked mark: (_) @label of: (_) @of)');
		expect(checked(await marked({ optional: false }))).toEqual([{ code: 'portable-slot-unread', path: 'declaration.function', kinds: ['marked'], slot: 'label', line: 4 }]);
		expect(checked(await marked({ optional: true }))).toEqual([]);
	});

	it('agree where the claim tests the text of what it reads the slot from, so a node without it reads as another path', async () => {
		const slots = { of: { optional: false } };
		const vocabulary = declaredVocabulary({ 'declaration.variable': { name: false, value: false }, 'declaration.function': { ...slots, mark: false }, 'declaration.function.marked': { ...slots, markLabel: { optional: false } }, identifier: {} });
		const marked = (capture: string, test: string) => emit(vocabulary, claims, '(marked) @declaration.function', '(marked of: (_) @of)', `((marked mark: (_)? @${capture}) @declaration.function.marked ${test})`);
		for (const capture of ['markLabel', 'mark_label']) expect(checked(await marked(capture, `(#eq? @${capture} "yes")`))).toEqual([]);
		expect(checked(await marked('mark_label', '(#eq? @declaration.function.marked "x=y;")'))).toMatchObject([{ code: 'portable-slot-unread', slot: 'markLabel' }]);
	});

	it('agree where a claim states empty the required list its kind lacks', async () => {
		const required = variable({ name: false, value: false, labels: { optional: false, arity: 'list' } });
		expect(checked(await emit(required, claims))).toEqual([{ code: 'portable-slot-unread', path: 'declaration.variable', kinds: ['item'], slot: 'labels', line: 1 }]);
		const stated = await emit(required, claims, '((item) (#set! empty labels))');
		expect(checked(stated)).toEqual([]);
		expect(stated.emit.table.paths['declaration.variable']!.arms.map(({ when }) => when[0])).toEqual([{ empty: ['labels'] }]);
	});

	it('refuse an empty list on a slot the path has no list for, one the kind reads, and a kind no claim reads', async () => {
		const declared = variable({ name: false, value: false, label: { optional: false }, labels: { optional: false, arity: 'list' } });
		await expect(emit(declared, claims, '((item) (#set! empty type))')).rejects.toThrow('line 4: #set! empty names type of item, and declaration.variable has no list slot of that name');
		await expect(emit(declared, claims, '((item) (#set! empty label))')).rejects.toThrow('declaration.variable has no list slot of that name');
		await expect(emit(declared, '(item name: (_) @name value: (_) @labels)', '((item) (#set! empty labels))')).rejects.toThrow('which the claims of that kind read from its content');
		await expect(emit(declared, claims, '((marked) (#set! empty labels))')).rejects.toThrow('a kind no claim reads');
	});
});
