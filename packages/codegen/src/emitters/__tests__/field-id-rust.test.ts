import { describe, expect, it } from 'vitest';
import { fieldConstName, fieldIdsEmitInput } from '../field-id-rust.ts';

describe('the field id table', () => {
	it('lists one constant per parser field, in id order', () => {
		const tables = {
			sourceArtifact: 'parser.c',
			parser: null,
			kindIds: new Map(),
			folds: new Map(),
			fieldIds: new Map([
				['return_type', { id: 3 }],
				['name', { id: 1 }],
				['body', { id: 2 }]
			])
		};
		expect(fieldIdsEmitInput('rust', tables)).toEqual({
			grammar: 'rust',
			fields: [
				{ name: 'NAME', id: 1 },
				{ name: 'BODY', id: 2 },
				{ name: 'RETURN_TYPE', id: 3 }
			]
		});
	});

	it('names a field constant by the field name in upper case', () => {
		expect(fieldConstName('type_parameters')).toBe('TYPE_PARAMETERS');
	});
});
