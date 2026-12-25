import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';
import { emitFrom } from '../../../__tests__/helpers/emit-from.ts';
import { bareNodeKindsOf } from '../from.ts';
import { storageNodeOf } from '../node-map.ts';

const RULES = [
	'source: ($) => repeat(choice($.rule, $.entry))',
	"rule: ($) => seq('case', field('body', choice($.expression_statement, $.throw_statement, $.block)))",
	"entry: ($) => seq('let', field('key', choice($.quoted, $.computed)))",
	"block: ($) => seq('{', repeat(field('statements', choice($.expression_statement, $.throw_statement))), '}')",
	"expression_statement: ($) => seq(field('expression', choice($.call, $.update)), ';')",
	"throw_statement: ($) => seq('throw', field('expression', $._expression), ';')",
	"quoted: ($) => seq('<', field('content', $.fragment), '>')",
	"computed: ($) => seq('[', field('content', $._expression), ']')",
	'_expression: ($) => choice($.call, $.update, $.sum)',
	"call: ($) => seq(field('callee', $.word), '(', ')')",
	"update: ($) => seq(field('argument', $.word), '++')",
	"sum: ($) => prec.left(seq(field('left', $.word), '+', field('right', $.word)))",
	'fragment: () => /[0-9]+/'
];

const assembled = async (edits: string) => {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: RULES.join(', ') }, edits);
	return assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
};
const nodesTakenAt = async (edits: string, kind: string, name: string): Promise<readonly string[]> => {
	const { nodeMap } = await assembled(edits);
	const slot = storageNodeOf(nodeMap.nodes.get(kind)!).slots.find((held) => held.name === name)!;
	return [...bareNodeKindsOf(slot, nodeMap)!].sort();
};
const DEFAULTS = "edits: { rule: { 'body:/(expression_statement)': arm.default }, entry: { 'key:/(quoted)': arm.default } }";

describe('a lone node in a slot that declares a default', () => {
	it('goes into the default or nowhere, where another kind takes some of the nodes the default takes', async () => {
		expect(await nodesTakenAt(DEFAULTS, 'rule', 'body')).toEqual(['call', 'update']);
	});

	it('goes into another kind that takes none of the nodes the default takes', async () => {
		expect(await nodesTakenAt(DEFAULTS, 'entry', 'key')).toEqual(['call', 'fragment', 'sum', 'update']);
	});

	it('goes into the only kind that can hold it where no default is declared', async () => {
		expect(await nodesTakenAt('', 'rule', 'body')).toEqual(['sum']);
	});

	it('is routed by the coercer as the types say', async () => {
		const { nodeMap, generatedIdTables } = await assembled(DEFAULTS);
		const src = emitFrom({ grammar: 'demo', nodeMap, generatedIdTables });
		const bodyOf = (name: string): string => {
			const start = src.indexOf(`function ${name}(`);
			return src.slice(start, src.indexOf('\n}', start));
		};
		expect([...bodyOf('_givesWay').matchAll(/case "(\w+)":/g)].map(([, kind]) => kind)).toEqual(['expression_statement', 'throw_statement']);
		expect(bodyOf('_placeKind')).toContain('_givesWay(defaultArm, arms[0]) ? undefined : arms[0]');
	});
});
