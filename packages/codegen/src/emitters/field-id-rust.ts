import { generatedFieldIds, type GeneratedIdTables } from '../dsl/symbol-table.ts';
import { parserTablesHeader } from '../util/generated-source.ts';

export function fieldConstName(name: string): string {
	return name.toUpperCase();
}

export function emitFieldIdRust(grammar: string, tables: GeneratedIdTables): string {
	const lines = [
		parserTablesHeader(grammar),
		'',
		'use ::sittir_core::types::FieldId;',
		''
	];
	for (const { name, id } of generatedFieldIds(tables)) lines.push(`pub const ${fieldConstName(name)}: FieldId = FieldId(${id});`);
	lines.push('');
	return lines.join('\n');
}
