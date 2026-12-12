import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '../../../../types/rule-types.ts';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const repeat = (content: unknown) => ({ type: REPEAT, content });
const optional = (content: unknown) => choice(content, { type: 'BLANK' });

const rulesWith = (binding: unknown) =>
	({
		program: repeat(choice(sym('lets'), sym('vars'), sym('fors'), sym('loops'))),
		lets: seq(str('let'), field('items', sym('declarator'))),
		vars: seq(str('var'), field('items', sym('declarator'))),
		fors: seq(str('for'), field('items', sym('binding'))),
		loops: seq(str('loop'), field('items', sym('binding'))),
		declarator: seq(field('name', sym('identifier')), optional(seq(str('='), field('value', sym('identifier'))))),
		binding,
		identifier: { type: PATTERN, value: '[a-z]+' }
	}) as never;

const HOLDERS = ['lets', 'vars', 'fors', 'loops'].flatMap((holder) => [`(${holder}) @statement.${holder}`, `(${holder} items: (_) @declarators)`]);
const DECLARATOR = ['(declarator) @declaration.variable', '(declarator name: (_) @name)', '(declarator value: (_) @value)'];

const pathOf = async (binding: unknown, claims: readonly string[]) => {
	const rules = rulesWith(binding);
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings([...HOLDERS, ...DECLARATOR, ...claims].join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const path = emitPortable(input, nodeMap, kindEntries, new Map()).emit.table.paths['declaration.variable']!;
	const armOf = (builder: string) => path.arms.find((arm) => arm.builder === builder);
	return { root: path.root, declarator: armOf('declarator'), binding: armOf('binding') };
};

describe('a path whose arms no pick test tells apart, each taken by several seats', () => {
	it('builds at the root through the arm whose built slots include every other arm\'s', async () => {
		const { root, declarator, binding } = await pathOf(seq(str('@'), field('name', sym('identifier'))), ['(binding) @declaration.variable', '(binding name: (_) @name)']);
		expect(root).toBe(true);
		expect(declarator?.holders).toBeUndefined();
		expect(binding?.holders?.length).toBe(2);
	});

	it('has no root build when no arm\'s built slots include every other arm\'s', async () => {
		const { root, declarator, binding } = await pathOf(seq(str('@'), field('name', sym('identifier')), optional(seq(str(':'), field('mark', sym('identifier'))))), [
			'(binding) @declaration.variable',
			'(binding name: (_) @name)',
			'(binding mark: (_) @mark)'
		]);
		expect(root).toBe(false);
		expect(declarator?.holders?.length).toBe(2);
		expect(binding?.holders?.length).toBe(2);
	});
});
