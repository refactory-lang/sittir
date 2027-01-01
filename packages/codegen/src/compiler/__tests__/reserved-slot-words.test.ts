import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../compile.ts';
import { storageNodeOf } from '../model/node-map.ts';
import { grammarPackage } from '../../grammars.ts';
import type { GrammarName } from '@semmetree/model/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';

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
			for (const path of ['class.name', 'type_alias_declaration.value', 'throw_statement.expression', 'labeled_statement.label', 'object_properties.item', 'object_assignment_pattern.name'] as const) {
				for (const word of ['export', 'new', 'for', 'default']) expect(of(path), path).toContain(word);
			}
			for (const path of ['export_specifier.name', 'export_specifier.local', 'reexport_specifier.export', 'namespace_export.module_export_name'] as const) {
				expect(of(path), path).toEqual(['default']);
			}
			expect(of('member_expression.property')).toEqual([]);
			const rust = await reservedBySlot('rust');
			for (const word of ['unsafe', 'static', 'fn']) expect(rust.of('function_item.name'), word).toContain(word);
			for (const [path, relaxed] of [['attribute.path', 'unsafe'], ['lifetime.name', 'static']] as const) {
				expect(rust.of(path), path).toContain('fn');
				expect(rust.of(path), path).not.toContain(relaxed);
			}
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'are the words the leaf guard refuses where the grammar declares one set and the slot relaxes none',
		async () => {
			const { nodeMap, of } = await reservedBySlot('python');
			expect(nodeMap.wordLeafReserved).toContain('async');
			expect(nodeMap.wordLeafReserved).toContain('await');
			for (const path of ['function_definition.name', 'class_definition.name', 'attribute.property'] as const) {
				expect(of(path), path).toEqual(nodeMap.wordLeafReserved);
			}
		},
		FULL_PIPELINE_TIMEOUT
	);
});
