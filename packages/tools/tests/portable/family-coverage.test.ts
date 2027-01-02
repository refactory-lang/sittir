import type { PortableBuildTable } from '@semmetree/model/portable-table';
import { readFileSync } from 'node:fs';
import type { PortableNodeModel } from '@semmetree/model/node-model-portable';
import { describe, expect, it } from 'vitest';
import type { PortableCondition } from '@semmetree/model/portable-read-table';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { resolveRoutes, type ReadEntry } from '../../../codegen/src/bindings/routes.ts';
import { compileGrammar } from '../../../codegen/src/compiler/compile.ts';
import { loadGeneratedIdTables } from '../../../codegen/src/compiler/generated-metadata.ts';
import { collectGeneratedKindEntries } from '../../../codegen/src/dsl/symbol-table.ts';
import { findEntryForKindName } from '@semmetree/model/symbol-table';
import { collectKindEntries } from '../../../codegen/src/compiler/model/kind-discriminant.ts';
import { grammarPackage, nodeModelPath } from '../../../codegen/src/grammars.ts';
import { PORTABLE_NODE_MODEL_FILE } from '@semmetree/model/grammars';
import { familyCoverageOf } from '../../../codegen/src/emitters/overlays/portable/covered.ts';
import { distinctReadEntries } from '../../../codegen/src/emitters/overlays/portable/read-tests.ts';
import { loadInputs } from '../../src/inventory/index.ts';
import { readPortableTable } from '@semmetree/codegen/grammars';

const pythonTable = readPortableTable('python')!;
const rustTable = readPortableTable('rust')!;
const typescriptTable = readPortableTable('typescript')!;

type Grammar = 'python' | 'rust' | 'typescript';

const tables: Readonly<Record<Grammar, PortableBuildTable>> = { python: pythonTable, rust: rustTable, typescript: typescriptTable };

const modelOf = (grammar: Grammar): PortableNodeModel['kinds'] => (JSON.parse(readFileSync(nodeModelPath(grammar, PORTABLE_NODE_MODEL_FILE), 'utf8')) as PortableNodeModel).kinds;

const armless = (grammar: Grammar): readonly string[] =>
	Object.entries(tables[grammar].paths)
		.filter(([, row]) => row.arms.length === 0)
		.map(([path]) => path)
		.sort();

const FAMILIES: Readonly<Record<Grammar, readonly (readonly [kind: string, path: string, cases: number, refinements: number])[]>> = {
	python: [
		['augmented_assignment', 'expression.assignment.compound', 13, 13],
		['binary_operator', 'expression.binary', 13, 13],
		['boolean_operator', 'expression.binary.logical', 2, 2],
		['comparison_operator', 'expression.binary', 132, 12],
		['comparison_operator_comparator', 'element.comparator', 11, 11],
		['complex_pattern', 'pattern.expression.binary.arithmetic', 2, 2],
		['unary_operator', 'expression.unary', 3, 3]
	],
	rust: [
		['binary_expression', 'expression.binary', 18, 18],
		['compound_assignment_expr', 'expression.assignment.compound', 10, 10],
		['range_expression_bounded', 'expression.range', 3, 3],
		['range_expression_upper_bounded', 'expression.range', 2, 2],
		['range_pattern_bounded', 'pattern.expression.range', 3, 3],
		['range_pattern_upper_bounded', 'pattern.expression.range', 2, 2],
		['unary_expression', 'expression.unary', 3, 3]
	],
	typescript: [
		['augmented_assignment_expression', 'expression.assignment.compound', 15, 15],
		['binary_expression_default', 'expression.binary', 24, 24],
		['for_declaration_block_scoped', 'declaration.variable', 2, 2],
		['for_initializer_block_scoped', 'declaration.variable', 2, 2],
		['lexical_declaration', 'declaration.variable', 2, 2],
		['unary_expression', 'expression.unary', 7, 7],
		['update_expression_postfix', 'expression.update', 2, 2],
		['update_expression_prefix', 'expression.update', 2, 2]
	]
};

describe('a family path no build takes', () => {
	it.each(Object.keys(FAMILIES) as Grammar[])(
		'%s: a kind no arm of a family path builds is covered when one refinement holds each of its cases, and every kind that reads as an armless path is',
		async (grammar) => {
			const covered = Object.entries(modelOf(grammar)).flatMap(([kind, entry]) => (entry.covered ?? []).map((family) => ({ kind, ...family })));
			expect(covered.map(({ kind, path, cases, refinements }) => [kind, path, cases, refinements.length])).toEqual(FAMILIES[grammar]);
			expect(covered.filter(({ overlapping }) => overlapping !== undefined)).toEqual([]);
			const entries = collectGeneratedKindEntries(await loadGeneratedIdTables(grammar));
			expect(covered.filter(({ kind }) => findEntryForKindName(entries, kind) === undefined)).toEqual([]);
			expect(covered.filter(({ kind, path }) => tables[grammar].paths[path]!.arms.some((arm) => arm.kind === findEntryForKindName(entries, kind)!.id))).toEqual([]);
			expect(armless(grammar).filter((path) => !covered.some((family) => family.path === path))).toEqual([]);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'is refused when a value of its kind has no refinement',
		async () => {
			const [input] = await loadInputs(['python']);
			const generatedIdTables = await loadGeneratedIdTables('python');
			const { nodeMap } = await compileGrammar({ package: grammarPackage('python'), generatedIdTables });
			const routes = resolveRoutes(input!);
			const model = modelOf('python');
			const tests = new Map<ReadEntry, readonly PortableCondition[]>(
				[...routes.readEntries].flatMap(([kind, list]) => {
					const written = distinctReadEntries(list);
					return list.map((entry) => [entry, model[kind]!.read![written.findIndex((alike) => distinctReadEntries([alike, entry]).length === 1)]!.test] as const);
				})
			);
			const readEntries = new Map([...routes.readEntries].map(([kind, list]) => [kind, kind === 'binary_operator' ? list.filter((entry) => entry.vocab !== 'expression.binary.arithmetic.add') : list]));
			expect(() => familyCoverageOf({ routes: { ...routes, readEntries }, input: input!, nodeMap, table: pythonTable, readTest: (entry) => tests.get(entry)!, kindEntries: collectKindEntries(nodeMap, generatedIdTables) })).toThrow(
				'portable-family-uncovered: binary_operator reads as expression.binary, a path no build takes, when no refinement of it holds: binary_operator { operator: "+" }'
			);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
