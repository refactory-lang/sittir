import { generatedFieldIds, type GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { FieldIdsEmitInput } from './inputs/id-tables.ts';

export function fieldConstName(name: string): string {
	return name.toUpperCase();
}

export function fieldIdsEmitInput(grammar: string, tables: GeneratedIdTables): FieldIdsEmitInput {
	return { grammar, fields: generatedFieldIds(tables).map(({ name, id }) => ({ name: fieldConstName(name), id })) };
}
