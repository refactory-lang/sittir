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

const GRAMMAR = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat(choice($.statement_switch, $.value_switch))',
		"statement_switch: ($) => seq('do', '{', repeat(field('cases', $.statement_rule)), '}')",
		"value_switch: ($) => seq('give', '{', repeat(field('cases', $.value_rule)), '}')",
		"statement_rule: ($) => seq(field('label', $.word), '->', field('body', choice($.call, $.block)))",
		"value_rule: ($) => seq(field('label', $.word), '=>', field('body', choice($.word, $.leave, $.block)))",
		"block: ($) => seq('{', repeat(field('statements', choice($.call, $.leave))), '}')",
		"call: ($) => seq(field('callee', $.word), '(', ')', ';')",
		"leave: ($) => seq('leave', field('value', $.word), ';')",
		'word: () => /[a-z]+/'
	].join(', ')
};
const RULE = 'clause.case.switch.rule';
const CLAIMS = [
	'(statement_switch cases: (_)* @cases) @statement.switch',
	'(value_switch cases: (_)* @cases) @expression.switch',
	`(statement_rule label: (_) @label) @${RULE}`,
	'(statement_rule body: (block statements: (_)* @statements))',
	'(statement_rule body: (call) @statements)',
	`(value_rule label: (_) @label) @${RULE}`,
	'(value_rule body: (block statements: (_)* @statements))',
	'(value_rule body: (leave) @statements)',
	'(value_rule body: (_) @body)',
	'(block statements: (_)* @statements) @statement.block',
	'(call callee: (_) @callee) @expression.call',
	'(leave value: (_) @value) @statement.return'
];
const VOCABULARY = declaredVocabulary({
	'statement.switch': { cases: { arity: 'list' } },
	'expression.switch': { cases: { arity: 'list' } },
	[RULE]: { label: false, statements: { arity: 'list' }, body: false },
	'statement.block': { statements: { arity: 'list' } },
	'expression.call': { callee: false },
	'statement.return': { value: false }
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a list that one arm keeps in two places', () => {
	const emitted = async () => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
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
		const { emit } = emitPortable(input, nodeMap, kindEntries, new Map());
		const armOf = (kind: string) => emit.table.paths[RULE]!.arms.find((arm) => arm.kind === id(kind))!;
		return { id, armOf, diagnostics: emitThroughPin('src/portable/build.ts', emit).diagnostics };
	};

	it('takes in its holder every item that either place takes', async () => {
		const { id, armOf } = await emitted();
		const rule = armOf('statement_rule');
		expect(rule.slots.filter(({ name }) => name === 'statements')).toHaveLength(2);
		for (const test of rule.when) if ('kinds' in test && test.slot === 'statements') expect(test.kinds).toEqual(expect.arrayContaining([id('call'), id('leave')]));
	}, 150_000);

	it('fills a place that holds one node from one slot at a time, where two slots share the place', async () => {
		const { armOf, diagnostics } = await emitted();
		const { slots, owners } = armOf('value_rule');
		const inPlace = slots.flatMap(({ name, steps }, i) => (steps.length === 1 && steps[0]!.key === 'body' ? [{ name, i }] : []));
		expect(inPlace.map(({ name }) => name).toSorted()).toEqual(['body', 'statements']);
		expect(owners?.filter((owner) => inPlace.every(({ i }) => owner.includes(i)))).toEqual([]);
		expect(diagnostics).toEqual([]);
	}, 150_000);
});
