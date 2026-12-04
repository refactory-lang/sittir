import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../compile.ts';
import { storageNodeOf } from '../model/node-map.ts';
import { grammarPackage, type GrammarName } from '../../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';

async function reservedBySlot(grammar: GrammarName) {
	const { nodeMap } = await compileGrammar({ package: grammarPackage(grammar) });
	const slots = (kind: string) => {
		const node = nodeMap.nodes.get(kind);
		if (node === undefined) throw new Error(`no node ${kind}`);
		return storageNodeOf(node).slots;
	};
	return {
		nodeMap,
		of(path: `${string}.${string}`): readonly string[] | undefined {
			const [kind, name] = path.split('.') as [string, string];
			const slot = slots(kind).find((candidate) => candidate.name === name);
			if (slot === undefined) throw new Error(`no slot ${path}`);
			return slot.reservedWords;
		}
	};
}

describe('the words a slot refuses', () => {
	it(
		'are its wordsets less the keywords its word references relax, directly or through supertypes',
		async () => {
			const { of } = await reservedBySlot('typescript');
			for (const path of ['class.name', 'break_statement.label', 'type_alias_declaration.value'] as const) {
				expect(of(path), path).toContain('export');
				expect(of(path), path).toContain('new');
				expect(of(path), path).toContain('for');
			}
			for (const path of ['throw_statement.expression', 'return_statement.expression', 'labeled_statement.label'] as const) {
				expect(of(path), path).toContain('for');
				expect(of(path), path).not.toContain('export');
				expect(of(path), path).not.toContain('new');
			}
			for (const path of ['object.properties', 'object_pattern.properties', 'object_assignment_pattern.left'] as const) {
				expect(of(path), path).toContain('export');
				expect(of(path), path).toContain('new');
				expect(of(path), path).toContain('for');
			}
			expect(of('member_expression.property')).toBeUndefined();
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'refuse a word the leaf guard admits where the slot reaches no reference that relaxes it',
		async () => {
			const { nodeMap, of } = await reservedBySlot('python');
			expect(nodeMap.wordLeafReserved).not.toContain('async');
			for (const path of ['function_definition.name', 'class_definition.name', 'attribute.property'] as const) {
				expect(of(path), path).toContain('async');
				expect(of(path), path).toContain('await');
			}
		},
		FULL_PIPELINE_TIMEOUT
	);
});
