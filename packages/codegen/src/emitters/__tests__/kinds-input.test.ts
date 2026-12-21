import { describe, expect, it } from 'vitest';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';
import { kindsEmitInput } from '../types.ts';

const entry = (member: string, id: number, kind = member): KindEnumEntry => ({ member, id, kind });

describe('the kinds emit input', () => {
	it('lists every member with its id, in catalog order, and names the error member', () => {
		expect(kindsEmitInput([entry('Identifier', 5, 'identifier'), entry('_FieldName', 49, '_field_name'), entry('Error', 65535, 'ERROR')])).toEqual({
			members: [
				{ member: 'Identifier', id: 5 },
				{ member: '_FieldName', id: 49 },
				{ member: 'Error', id: 65535 }
			],
			errorMember: 'Error'
		});
	});

	it('refuses a catalog with no error entry', () => {
		expect(() => kindsEmitInput([entry('Identifier', 5, 'identifier')])).toThrow(/no ERROR entry|ERROR/);
	});
});
