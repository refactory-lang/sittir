import { beforeAll, describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, resolveModifiers } from '../../../../bindings/index.ts';
import { slotModelOf } from '../../../../bindings/input.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.parameter)',
		"parameter: ($) => seq($.word, ':', field('type', choice($.primitive_type, $.type_identifier)), ';')",
		"primitive_type: () => choice('u8', 'i8', 'usize')",
		'type_identifier: () => /[A-Z][a-z]*/'
	].join(', ')
};

const BINDINGS = [
	'((primitive_type) @type.int8 (#eq? @type.int8 "i8"))',
	'((primitive_type) @type.int8.unsigned (#eq? @type.int8.unsigned "u8"))',
	'((primitive_type) @type.size.unsigned (#eq? @type.size.unsigned "usize"))'
].join('\n');

const tableOf = (surface: string, name: string): string[] => {
	const start = surface.indexOf(`export const ${name}: `);
	return surface
		.slice(surface.indexOf('\n', start) + 1, surface.indexOf('} satisfies', start))
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
};

describe("a modifier an enum's keyword member carries, decided by the member's fixed text", () => {
	let surface: string;
	let id: (kind: string) => number;

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		const vocabulary = declaredVocabulary({ 'type.int8': { unsigned: true }, 'type.size': { unsigned: true } });
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		id = (kind) => kindEntries.find((entry) => entry.kind === kind)!.id;
		const bindings = resolveModifiers(await readBindings(BINDINGS), vocabulary, model);
		surface = emitPortable({ grammar: 'g', bindings, model, textTokens: new Set(), layoutSlots: [], vocabulary }, nodeMap, kindEntries, new Map()).surface;
	}, 120_000);

	it('keys the modifier by the stamped kind the reader gives the member, holding always on each member whose text the claim names', () => {
		expect(tableOf(surface, 'queryModifiers')).toEqual(['[TSKindId.U8Keyword]: {"unsigned":{"op":"and","of":[]}},', '[TSKindId.UsizeKeyword]: {"unsigned":{"op":"and","of":[]}},']);
	});

	it('lists, on a slot that holds the enum, the ids of the members carrying the modifier, which the native slot test selects by', () => {
		expect(tableOf(surface, 'querySlotModifiers')).toEqual([`${id('parameter')}: {"type":{"unsigned":{"types":[${id('u8_keyword')},${id('usize_keyword')}],"kinds":[]}}},`]);
	});
});
