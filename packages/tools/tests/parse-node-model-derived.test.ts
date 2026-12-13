import { describe, expect, it } from 'vitest';
import { parseNodeModel } from '../src/validate/common.ts';

const MODEL = JSON.stringify({
	name: 'g',
	root: 'program',
	nodes: [
		{
			kind: 'call',
			modelType: 'branch',
			typeName: 'Call',
			factoryShape: 'config',
			slotDefaults: { arguments: 'spread' },
			slots: [
				{
					name: 'function',
					propertyName: 'function',
					required: true,
					multiple: false,
					nonEmpty: false,
					storageInfo: 'verbatim',
					values: [{ kind: 'node-ref', multiplicity: 'single', parseKind: 'identifier' }]
				},
				{
					name: 'argument',
					propertyName: 'arguments',
					required: false,
					multiple: true,
					nonEmpty: false,
					storageInfo: 'verbatim',
					registered: true,
					optionDefaultArm: 'comma',
					values: [
						{ kind: 'node-ref', multiplicity: 'array', name: '_expression', parseKind: 'expression' },
						{ kind: 'node-ref', multiplicity: 'array', parseKind: 'spread' }
					]
				}
			]
		},
		{
			kind: '_hidden_envelope',
			modelType: 'envelope',
			typeName: 'HiddenEnvelope',
			slots: [{ name: 'identifier', propertyName: 'identifier', required: true, multiple: false, nonEmpty: false, storageInfo: 'verbatim', values: [{ kind: 'node-ref', multiplicity: 'single', parseKind: 'identifier' }] }]
		}
	]
});

describe('parseNodeModel derives what the node model leaves out', () => {
	it('reads a slot\'s kinds as its values\' names, where a name the record omits is the parse kind', () => {
		expect(parseNodeModel(MODEL).slotKinds.call).toEqual({ function: ['identifier'], arguments: ['_expression', 'spread'] });
	});

	it('reads the slot defaults the record writes', () => {
		expect(parseNodeModel(MODEL).slotDefaults.call).toEqual({ arguments: 'spread' });
	});

	it('gives every kind with a factory its slots\' factory metadata, the option default included', () => {
		expect(parseNodeModel(MODEL).factorySlots).toEqual({
			call: {
				function: { propertyName: 'function', required: true, multiple: false, nonEmpty: false },
				argument: { propertyName: 'arguments', required: false, multiple: true, nonEmpty: false, registered: true, optionDefault: 'comma' }
			}
		});
	});
});
