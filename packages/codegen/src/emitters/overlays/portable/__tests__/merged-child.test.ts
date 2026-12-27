import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../../bootstrap/bootstrap.ts';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitThroughPin } from '../../../pinned/__tests__/support.ts';
import { emitPortable, type PortableOutputs } from '../index.ts';

const CALL = 'expression.call';
const MEMBER = 'expression.member';
const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.call)',
		"call: ($) => seq(field('function', $.member), '(', field('argument', $.identifier), ')')",
		"member: ($) => seq(field('object', $.identifier), '.', optional(field('type', $.type_argument)), field('property', $.identifier))",
		"type_argument: ($) => seq('<', field('name', $.identifier), '>')",
		'identifier: () => /[a-z]+/'
	].join(', ')
};
const CLAIMS = [
	`(call) @${CALL}`,
	'(call function: (member) @callee)',
	'(call function: (member type: (_) @typeArgument))',
	'(call argument: (_) @argument)',
	`(member) @${MEMBER}`,
	'(member object: (_) @object)',
	'(member property: (_) @property)',
	'((member type: (_) @dropped) (#set! reason "read on the call"))',
	'(type_argument) @type.argument',
	'(type_argument name: (_) @name)'
];
const VOCABULARY = declaredVocabulary({
	[CALL]: { callee: false, typeArgument: false, argument: false },
	[MEMBER]: { object: false, property: false },
	'type.argument': { name: false }
});

describe('a slot that fills a part of the child another slot gives whole', () => {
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

	it('stands beside it in one form of the arm, though the child has a builder of its own', () => {
		const [arm, ...others] = outputs.emit.table.paths[CALL]!.arms;
		expect(others).toEqual([]);
		expect(arm!.slots.map(({ name }) => name).sort()).toEqual(['argument', 'callee', 'typeArgument']);
		expect(arm!.owners).toBeUndefined();
	});

	it.skipIf(!isBootstrapped(bootstrapDir()))('goes into that child where the child is given by its slots, and is refused beside one already built', () => {
		const { text, diagnostics } = emitThroughPin('src/portable/build.ts', outputs.emit);
		expect(diagnostics).toEqual([]);
		const type = `type: input.typeArgument === undefined ? undefined : expression_call$${id('call')}_typeArgument(input.typeArgument)`;
		const start = text!.indexOf(`const expression_call$${id('call')} = `);
		const build = text!.slice(start, text!.indexOf('\n};', start));
		expect(build).toMatch(/if \(typeof callee\$given === 'object' && !isNode\(callee\$given\) && \(callee\$given\.\$path === 'expression\.member'\)\) \{[^}]*refuseUnheld\('expression\.member', callee\$given, \['object', 'property'\]\)/);
		expect(build.match(/b\.member\(\{.*\}\)/g)).toEqual([expect.stringContaining(type)]);
		expect(build).toContain("if (!(input.typeArgument === undefined)) throw noFormBuildsError('g', 'expression.call', input, []);");
		expect(build).toContain(`function: input.callee === undefined ? missing('expression.call.callee') : expression_call$${id('call')}_callee(input.callee)`);
	}, 150_000);
});
