import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import type { Vocabulary } from '../../../../bindings/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const optional = (content: unknown) => ({ type: CHOICE, members: [content, { type: 'BLANK' }] });
const repeat = (content: unknown) => ({ type: REPEAT, content });

const RULES = {
	program: repeat(sym('alias')),
	alias: seq(str('type'), field('name', sym('identifier')), optional(field('where_clause', sym('clause'))), str('='), field('value', sym('identifier')), optional(field('trailing_where_clause', sym('clause'))), str(';')),
	clause: seq(str('where'), field('predicates', sym('predicates'))),
	predicates: seq(field('item', sym('predicate')), repeat(seq(str(','), field('item', sym('predicate'))))),
	predicate: seq(field('left', sym('identifier')), str(':'), field('bound', sym('identifier'))),
	identifier: { type: PATTERN, value: '[A-Z]+' }
} as never;

const PATH = 'declaration.type.type_alias';
const CLAIMS = [
	`(alias name: (_) @name) @${PATH}`,
	'(alias value: (_) @value)',
	'(alias where_clause: (clause predicates: (predicates item: (_) @bounds)))',
	'(alias trailing_where_clause: (clause predicates: (predicates item: (_) @bounds)))',
	'(predicate left: (_) @left) @clause.where.predicate'
];

const declaringSplit: Vocabulary = {
	...EMPTY_VOCABULARY,
	kinds: new Map([[PATH, { name: 'TypeAlias', own: new Map([['split', { optional: true, modifier: false }]]), parent: undefined, refines: undefined }]]),
	slots: (path) => (path === PATH ? new Map([['split', { optional: true, modifier: false }]]) : new Map())
};

const boundsOf = async (vocabulary: Vocabulary, claims: readonly string[] = CLAIMS): Promise<readonly PortableSlotRoute[]> => {
	const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
	const table = emitPortable(input, nodeMap, kindEntries, new Map()).emit.table;
	return table.paths[PATH]!.arms[0]!.slots.filter((route) => route.name === 'bounds');
};

describe("a list slot whose routes reach two places that hold one kind", () => {
	it("stamps the second place's route with the holder's split count", async () => {
		const bounds = await boundsOf(declaringSplit);
		expect(bounds.map((route) => [route.steps[0]!.key, route.split])).toEqual([
			['whereClause', undefined],
			['trailingWhereClause', 'split']
		]);
	});

	it("takes the places in the grammar's order, whatever the order of their claims", async () => {
		const bounds = await boundsOf(declaringSplit, [...CLAIMS.slice(0, 2), CLAIMS[3]!, CLAIMS[2]!, CLAIMS[4]!]);
		expect(bounds.map((route) => [route.steps[0]!.key, route.split])).toEqual([
			['whereClause', undefined],
			['trailingWhereClause', 'split']
		]);
	});

	it('is refused on a path whose vocabulary declares no split', async () => {
		await expect(boundsOf(EMPTY_VOCABULARY)).rejects.toThrow(/declaration\.type\.type_alias's bounds reaches two places that hold one kind.*declares no split/);
	});
});
