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

const rulesWith = (blockHolds: readonly string[]) =>
	({
		program: repeat(choice(sym('ifs'), sym('block'))),
		block: seq(str('{'), repeat(choice(...blockHolds.map(sym))), str('}')),
		ifs: seq(str('if'), field('condition', sym('identifier')), optional(field('alternative', sym('elifs')))),
		elifs: seq(str('elif'), field('condition', sym('identifier')), optional(field('alternative', sym('elifs')))),
		identifier: { type: PATTERN, value: '[a-z]+' }
	}) as never;

const CLAIMS = ['ifs', 'elifs'].flatMap((kind) => [`(${kind}) @statement.if`, `(${kind} condition: (_) @condition)`, `(${kind} alternative: (_) @alternative)`]);

const pathOf = async (blockHolds: readonly string[]) => {
	const rules = rulesWith(blockHolds);
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const path = emitPortable(input, nodeMap, kindEntries, new Map()).emit.table.paths['statement.if']!;
	const armOf = (builder: string) => path.arms.find((arm) => arm.builder === builder);
	return { root: path.root, ifs: armOf('ifs'), elifs: armOf('elifs') };
};

describe('a path whose arms no pick test tells apart, one of them seated only in slots of the path\'s own kinds', () => {
	it('builds at the root through the arm that stands alone: an elif sits only in an if\'s or an elif\'s alternative', async () => {
		const { root, ifs, elifs } = await pathOf(['ifs']);
		expect(root).toBe(true);
		expect(ifs?.holders).toBeUndefined();
		expect(elifs?.holders?.length).toBe(2);
	});

	it('has no root build when that arm also sits in a slot of another kind, its built slots the same as the other arm\'s', async () => {
		const { root, ifs, elifs } = await pathOf(['ifs', 'elifs']);
		expect(root).toBe(false);
		expect(ifs?.holders?.length).toBe(2);
		expect(elifs?.holders?.length).toBe(3);
	});
});
