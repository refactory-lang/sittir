import { describe, it, expect } from 'vitest';
import { snakeToCamel, projectSlotNaming } from '../model/node-map.ts';
import type { AssembledNonterminal, NodeOrTerminal } from '../model/node-map.ts';

function refValue(storageKind: string, parseKind = storageKind, multiplicity: 'single' | 'array' = 'single'): NodeOrTerminal {
	return {
		kind: 'node-ref',
		node: { name: storageKind, kind: storageKind },
		parseKind: { kind: 'unresolved-ref', name: parseKind },
		multiplicity
	} as unknown as NodeOrTerminal;
}

const literalValue = { value: '_', multiplicity: 'single' } as unknown as NodeOrTerminal;

function namingOf(...values: NodeOrTerminal[]): ReturnType<typeof projectSlotNaming> {
	return projectSlotNaming({ values, hasTrailingDelimiter: false, hasLeadingDelimiter: false, fieldName: undefined } as unknown as AssembledNonterminal);
}

describe('projectSlotNaming', () => {
	it('names a slot of one kind after the kind', () => {
		expect(namingOf(refValue('expression'))).toEqual({
			storageName: 'expression',
			name: 'expression',
			propertyName: 'expression',
			paramName: 'expression',
			parseNames: ['expression']
		});
	});

	it('names a list in the plural on the surface and in the singular in storage', () => {
		const naming = namingOf(refValue('parameter', 'parameter', 'array'));
		expect(naming.storageName).toBe('parameter');
		expect(naming.propertyName).toBe('parameters');
	});

	it('names a slot content when one of its values has no parse kind, as a literal beside a node', () => {
		expect(namingOf(refValue('identifier'), literalValue).storageName).toBe('content');
	});

	it('trims a leading underscore from the storage name and keeps it in the parse name', () => {
		const naming = namingOf(refValue('_expression'));
		expect(naming.storageName).toBe('expression');
		expect(naming.parseNames).toEqual(['_expression']);
	});

	it('names a slot of several storage kinds content, though they share one parse kind', () => {
		const naming = namingOf(refValue('_simple_statements', 'block'), refValue('block'), refValue('_newline', 'block'));
		expect(naming.storageName).toBe('content');
		expect(naming.parseNames).toEqual(['block']);
	});

	it('takes the storage name from the storage kind and the parse name from the parse kind of an alias', () => {
		const naming = namingOf(refValue('interface_body', 'object_type'));
		expect(naming.storageName).toBe('interface_body');
		expect(naming.parseNames).toEqual(['object_type']);
	});

	it('names a slot of a hidden copy after the visible kind it copies', () => {
		const naming = namingOf({ ...refValue('_method_definition_member'), copyOf: 'method_definition' } as unknown as NodeOrTerminal);
		expect(naming.storageName).toBe('method_definition');
		expect(naming.propertyName).toBe('methodDefinition');
		expect(naming.parseNames).toEqual(['_method_definition_member']);
	});
});

describe('snakeToCamel — reserved accessor names', () => {
	it('appends a trailing underscore to Object.prototype member names', () => {
		expect(snakeToCamel('constructor')).toBe('constructor_');
		expect(snakeToCamel('to_string')).toBe('toString_');
		expect(snakeToCamel('has_own_property')).toBe('hasOwnProperty_');
	});

	it('leaves an unaffected snake_case name unchanged', () => {
		expect(snakeToCamel('function_item')).toBe('functionItem');
	});
});
