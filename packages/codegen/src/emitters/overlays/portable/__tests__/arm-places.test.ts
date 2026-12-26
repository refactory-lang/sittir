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
		'source: ($) => repeat(choice($.mapping, $.alias))',
		"mapping: ($) => seq('[', field('parameter', $.mapped_parameter), ']')",
		"mapped_parameter: ($) => seq(field('name', $.identifier), 'in', field('bounds', $._type))",
		"alias: ($) => seq('type', field('value', $._type), ';')",
		'_type: ($) => choice($.identifier, $.infer_type, $.group)',
		"infer_type: ($) => prec.right(seq('infer', field('name', $.identifier), optional(seq('extends', field('bounds', $._type)))))",
		"group: ($) => seq('(', field('type', $._type), ')')",
		'identifier: () => /[a-z]+/'
	].join(', ')
};

const PARAMETER = 'type.parameter';
const CLAIMS = [
	`(mapped_parameter) @${PARAMETER}`,
	`(infer_type) @${PARAMETER}`,
	'(mapped_parameter name: (_) @name bounds: (_) @bounds)',
	'(infer_type name: (_) @name)',
	'(infer_type bounds: (_) @bounds)',
	'(group type: (_) @type) @type.group'
];
const VOCABULARY = declaredVocabulary({ [PARAMETER]: { name: false, bounds: false }, 'type.group': { type: false } });

describe('two kinds of one path that never stand in one place', () => {
	let outputs: PortableOutputs;
	let id: (kind: string) => number;

	beforeAll(async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		id = (kind) => kindEntries.find((entry) => entry.kind === kind)!.id;
		const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
		outputs = emitPortable({ grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set(), layoutSlots: [], vocabulary: VOCABULARY }, nodeMap, kindEntries, new Map());
	}, 120_000);

	it('are told apart by the place, and the one that takes all the other takes is built where no place says', () => {
		const path = outputs.emit.table.paths[PARAMETER]!;
		expect(outputs.pickDiagnostics.filter((diagnostic) => diagnostic.path === PARAMETER)).toEqual([]);
		expect(path.root).toBe(true);
		expect(path.arms.map(({ kind, holders }) => [kind, holders])).toEqual([
			[id('mapped_parameter'), [[id('mapping'), 'parameter']]],
			[id('infer_type'), undefined]
		]);
	});
});
