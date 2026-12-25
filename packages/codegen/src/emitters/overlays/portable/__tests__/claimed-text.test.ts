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
		'source: ($) => repeat($.variable)',
		"variable: ($) => seq(field('name', $.identifier), ':', field('type', $.type))",
		'type: ($) => choice($.identifier, $.list)',
		"list: ($) => seq('[', field('element', $.identifier), ']')",
		'identifier: () => /[a-z]+/'
	].join(', ')
};
const VARIABLE = 'declaration.variable';
const STRING = 'type.primitive.string';
const NUMBER = 'type.primitive.number';
const CLAIMS = [
	`(variable) @${VARIABLE}`,
	'(variable name: (_) @name)',
	'(variable type: (_) @type)',
	'(type (_) @element)',
	`((type (identifier) @_n) @${STRING} (#eq? @_n "str"))`,
	`((type (identifier) @_n) @${NUMBER} (#eq? @_n "int"))`,
	'(list) @type.list',
	'(list element: (_) @element)',
	'(identifier) @identifier'
];
const SLOT = { slot: true } as const;
const DECLARED = { [VARIABLE]: { name: SLOT, type: SLOT }, 'type.list': { element: SLOT }, identifier: { $value: { text: true } }, [STRING]: {}, [NUMBER]: {} } as const;

const emittedOf = async (claims: readonly string[], texts: readonly string[]): Promise<PortableOutputs> => {
	const raw = await evaluateTempGrammar(GRAMMAR, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const input = {
		grammar: 'g',
		bindings: await readBindings(claims.join('\n')),
		model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: declaredVocabulary(DECLARED, texts)
	};
	return emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
};

describe('a claim that fixes the whole text of a node, on a path the vocabulary declares as text', () => {
	let outputs: PortableOutputs;
	const mapEntry = (path: string): string => {
		const { source } = outputs.map;
		const start = source.indexOf(`\t\treadonly "${path}": {`);
		return source.slice(start, source.indexOf('\n\t\t};', start));
	};

	beforeAll(async () => {
		outputs = await emittedOf(CLAIMS, [STRING, NUMBER]);
	}, 120_000);

	it('states that text on the arm', () => {
		expect([STRING, NUMBER].map((path) => outputs.emit.table.paths[path]!.arms.map(({ text }) => text))).toEqual([['str'], ['int']]);
	});

	it('types the path by its text, and a slot that holds it by the path, never by the node', () => {
		expect(mapEntry(STRING)).toContain(`readonly $text: PortableTexts["${STRING}"];`);
		expect(outputs.map.reads.viewed).not.toContain(STRING);
		expect(mapEntry(VARIABLE)).toMatch(new RegExp(`V\\.Text<\\w+, "${STRING}">`));
		expect(mapEntry(VARIABLE)).not.toContain('T.Type.Parsed');
	});

	it("gives the path's guard the text", () => {
		expect(outputs.surface).toContain(`\t"${STRING}": "str";`);
		expect(outputs.surface).toContain(`\ttexts: { "int": ["${NUMBER}"], "str": ["${STRING}"] },`);
	});

	it('leaves a path that is no text a structure', async () => {
		const structured = await emittedOf(CLAIMS, [NUMBER]);
		expect(structured.emit.table.paths[STRING]!.arms.map(({ text }) => text)).toEqual([undefined]);
		expect(structured.map.reads.viewed).toContain(STRING);
	}, 120_000);

	it('refuses such a path on a node whose text the claim leaves open', async () => {
		const open = CLAIMS.map((claim) => (claim.includes('"str"') ? `(type (identifier)) @${STRING}` : claim));
		await expect(emittedOf(open, [STRING, NUMBER])).rejects.toThrow(`type as ${STRING}: the path reads as text, and the claim doesn't say which text the node has`);
	}, 120_000);
});
