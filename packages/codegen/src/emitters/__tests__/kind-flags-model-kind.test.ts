import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../../compiler/compile.ts';
import { NO_JOINS } from '../../compiler/model/join-seams/index.ts';
import { grammarPackage } from '../../grammars.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { planRenderOptions } from '../render-options-rs.ts';

const COMPILE_TIMEOUT = 120_000;
const KIND_LINE_BREAK_TERMINATED = 1 << 2;
const KIND_TERMINATOR_ONLY = 1 << 5;

describe('a kind entry named apart from its model kind takes its model kind’s flags', () => {
	it.each([
		['typescript', '_empty_member', '  ', KIND_TERMINATOR_ONLY],
		['python', '_suite_block_class_definition', '    ', KIND_LINE_BREAK_TERMINATED]
	] as const)(
		'%s %s',
		async (grammar, kind, indent, flag) => {
			const { nodeMap, generatedIdTables } = await compileGrammar({ package: grammarPackage(grammar) });
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const id = kindEntries.find((entry) => entry.kind === kind)?.id;
			expect(id).toBeDefined();
			const plan = planRenderOptions([], kindEntries, nodeMap, NO_JOINS, new Map(), indent, grammar);
			expect((plan.kindFlags.find((row) => row.id === id)?.flags ?? 0) & flag).toBe(flag);
		},
		COMPILE_TIMEOUT
	);
});
