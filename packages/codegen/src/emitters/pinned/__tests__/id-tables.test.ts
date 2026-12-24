import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { FieldIdsEmitInput } from '../../inputs/id-tables.ts';
import { emitThroughPin } from './support.ts';

const written = (input: FieldIdsEmitInput): string => {
	const { text, diagnostics } = emitThroughPin('src/render/field_ids.rs', input);
	expect(diagnostics).toEqual([]);
	return text!;
};

const HEAD = '// @generated from packages/rust/.sittir/src/parser.c - do not hand-edit.\n\nuse ::sittir_core::types::FieldId;\n';

describe.skipIf(!isBootstrapped(bootstrapDir()))('the field id module through the pinned builders', () => {
	it('writes the header, the type it names and one constant per field', () => {
		expect(
			written({
				grammar: 'rust',
				fields: [
					{ name: 'NAME', id: 1 },
					{ name: 'RETURN_TYPE', id: 3 }
				]
			})
		).toBe(`${HEAD}\npub const NAME: FieldId = FieldId(1);\npub const RETURN_TYPE: FieldId = FieldId(3);\n`);
	});

	it('writes the header and the import alone for a grammar with no fields', () => {
		expect(written({ grammar: 'rust', fields: [] })).toBe(HEAD);
	});
});
