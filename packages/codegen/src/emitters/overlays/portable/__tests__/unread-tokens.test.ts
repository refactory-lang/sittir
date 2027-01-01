import { beforeAll, describe, expect, it } from 'vitest';
import type { PortableBuildArm } from '@semmetree/model/portable-table';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { resolveModifiers } from '../../../../bindings/vocabulary.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries, findKindEntry } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.constant)',
		"constant: ($) => seq(optional(field('marks', $.marks)), 'const', field('name', $.word), field('type', optional(choice($.word, 'int', 'bool'))), '=', field('value', $.word), ';')",
		"marks: ($) => repeat1(choice($.note, 'public', 'private'))",
		"note: ($) => seq('@', field('of', $.word))",
		'word: () => /[a-z]+/'
	].join(', ')
};

const VOCABULARY = declaredVocabulary({ 'declaration.constant': { name: false, value: false, attributes: false, declared: false, whole: true }, expression: { value: false }, identifier: {} });

describe('the tokens an arm leaves unread', () => {
	let unreadWith: (...claims: readonly string[]) => Promise<readonly (readonly [string, readonly string[]])[]>;

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const constant = findKindEntry(kindEntries, 'constant')!.id;
		unreadWith = async (...claims) => {
			const text = ['(constant) @declaration.constant', '(constant name: (_) @name)', '(constant value: (_) @value)', '(note of: (_) @value) @expression', '(word) @identifier', ...claims].join('\n');
			const { emit, read } = emitPortable({ grammar: 'g', bindings: resolveModifiers(await readBindings(text), VOCABULARY, model), model, textTokens: new Set(), layoutSlots: [], vocabulary: VOCABULARY }, nodeMap, kindEntries, new Map());
			const arms: readonly PortableBuildArm[] = emit.table.paths['declaration.constant']!.arms.filter((arm) => arm.kind === constant);
			return arms.flatMap((arm) => (arm.unreadTokens ?? []).map(({ steps, kinds }) => [steps.map(({ key }) => key).join('.'), kinds.map((kind) => read.fixedText[kind]!).sort()] as const));
		};
	}, 120_000);

	it('are the other keywords of a slot only a flag holds, beside the content it can hold', async () => {
		expect(await unreadWith('(constant type: "int" @whole)', '(constant (marks (note) @attributes))')).toContainEqual(['type', ['bool']]);
	});

	it('are none in a slot the arm reads', async () => {
		expect((await unreadWith('(constant type: (_) @declared)', '(constant (marks (note) @attributes))')).map(([at]) => at)).not.toContain('type');
	});

	it('are the keywords of a list a route passes for its other items', async () => {
		expect(await unreadWith('(constant type: (_) @declared)', '(constant (marks (note) @attributes))')).toEqual([[expect.stringMatching(/^marks\./), ['private', 'public']]]);
	});
});
