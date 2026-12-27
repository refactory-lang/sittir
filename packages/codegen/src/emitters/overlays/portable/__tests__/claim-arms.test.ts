import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable, type PortableOutputs } from '../index.ts';

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.method)',
		"method: ($) => seq(optional(field('modifiers', $.modifiers)), field('name', $.identifier), choice(field('body', $.block), ';'))",
		"modifiers: ($) => repeat1(choice($.mark, 'public', 'final', $.native_modifier))",
		"mark: ($) => seq('@', field('name', $.identifier))",
		"native_modifier: () => 'native'",
		"block: ($) => seq('{', repeat(field('statements', $.identifier)), '}')",
		'identifier: () => /[a-z]+/'
	].join(', ')
};

const METHOD = 'declaration.method';
const SIGNATURE = 'declaration.method.signature';
const CLAIMS = [
	`((method (modifiers (mark)* @attributes (native_modifier) @extern) !body) @${METHOD})`,
	`((method !body) @${SIGNATURE})`,
	`(method) @${METHOD}`,
	`((method (modifiers (mark)* @attributes (native_modifier) @extern "public") !body) @${METHOD}.public)`,
	`((method (modifiers "public") body: (block)) @${METHOD}.public)`,
	'(method name: (_) @name)',
	'(method (modifiers (mark)* @attributes))',
	'(method body: (block statements: (_) @statements))',
	'(mark name: (_) @name) @attribute',
	'(native_modifier) @modifier.extern'
];
const SLOTS = { name: false, attributes: { arity: 'list' }, extern: false, statements: { arity: 'list' } } as const;
const VOCABULARY = declaredVocabulary({ [METHOD]: SLOTS, [SIGNATURE]: SLOTS, [`${METHOD}.public`]: SLOTS, attribute: { name: false }, 'modifier.extern': {} });

describe('the arm of a claim that rules a slot out, or captures a kind by its name', () => {
	let outputs: PortableOutputs;
	let id: (kind: string) => number;
	const armsOf = (path: string) => outputs.emit.table.paths[path]!.arms;
	const slotsOf = (path: string): readonly string[][] => armsOf(path).map(({ slots }) => [...new Set(slots.map(({ name }) => name))].sort());

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		id = (kind) => kindEntries.find((entry) => entry.kind === kind)!.id;
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		outputs = emitPortable({ grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set(), layoutSlots: [], vocabulary: VOCABULARY }, nodeMap, kindEntries, new Map());
	}, 120_000);

	it('has no slot below the one the claim says is absent', () => {
		expect(slotsOf(SIGNATURE)).toEqual([['attributes', 'extern', 'name']]);
	});

	it('takes at a slot only the kind its capture names, and nothing in its place', () => {
		const native = armsOf(METHOD).find(({ slots }) => slots.some(({ name }) => name === 'extern'))!;
		expect(native.slots.find(({ name }) => name === 'extern')!.seats.map(({ kinds }) => kinds)).toEqual([[id('native_modifier')]]);
		expect(native.presets.filter(({ kind }) => kind !== undefined)).toEqual([]);
	});

	it.each([METHOD, `${METHOD}.public`])('is tried before the arm of a claim that needs less and takes more: %s', (path) => {
		expect(outputs.pickDiagnostics.filter((diagnostic) => diagnostic.path === path)).toEqual([]);
		expect(slotsOf(path)).toEqual([
			['attributes', 'extern', 'name'],
			['attributes', 'extern', 'name', 'statements']
		]);
		expect(armsOf(path).map(({ when }) => when)).toEqual([[{ absent: ['statements'], required: ['extern', 'name'] }], [{ absent: [], required: ['name'] }]]);
	});
});
