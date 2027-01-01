import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';
import {
	AssembledBranch,
	AssembledList,
	AssembledPattern,
	type AssembledNode,
	type SeparatedListElementRule
} from '../../compiler/model/node-map.ts';
import type { RenderRule, SimplifiedRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import {kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

/**
 * Mirrors rust's `generic_type.type_arguments`: a slot admits an envelope
 * (`type_arguments`) whose own sole slot is a separated list
 * (`type_arguments_elements`). An array handed to the outer slot names one
 * element per entry of the INNER list — the envelope itself is 'direct'
 * (its raw factory takes the built list positionally), so the array goes to the
 * envelope's own coercer, which builds the list first
 * (rule 4, docs/factory-surface-issues.md).
 */
const ELEMENT_SIMPLIFIED_RULE: SimplifiedRule = { type: SYMBOL, name: 'identifier' };
const ELEMENT_RENDER_RULE: RenderRule = { type: SYMBOL, name: 'identifier' };

const LIST_RULE: SeparatedListElementRule = {
	type: CHOICE,
	members: [{ type: SYMBOL, name: 'identifier' }],
	multiplicity: 'array',
	separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
};

const KIND_ENTRIES: KindEnumEntry[] = [
	{ id: 1, kind: 'type_arguments', member: 'TypeArguments' },
	{ id: 2, kind: 'type_arguments_elements', member: 'TypeArgumentsElements' },
	{ id: 3, kind: 'identifier', member: 'Identifier' },
	{ id: 4, kind: 'comma', member: 'Comma', symbolName: ',', literalText: ',', anon: true },
	{ id: 5, kind: 'holder', member: 'Holder' }
];
const ID_TABLES = kindIdTablesOf(KIND_ENTRIES);

function makeNodeMap(kindEntries: readonly GeneratedKindEntry[]) {
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'type_arguments_elements',
		new AssembledList('type_arguments_elements', LIST_RULE, { kindEntries }, {
			separatorRule: undefined,
			simplifiedRule: ELEMENT_SIMPLIFIED_RULE,
			renderRule: ELEMENT_RENDER_RULE,
			kindEntries: KIND_ENTRIES
		})
	);
	const envelopeRule = flatten({
		type: FIELD,
		name: 'typeArgumentsElements',
		content: { type: SYMBOL, name: 'type_arguments_elements' }
	});
	nodes.set('type_arguments', new AssembledBranch('type_arguments', envelopeRule, envelopeRule, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	const holderRule = flatten({ type: SEQ, members: [{ type: STRING, value: 'use' }, { type: FIELD, name: 'arguments', content: { type: SYMBOL, name: 'type_arguments' } }] });
	nodes.set('holder', new AssembledBranch('holder', holderRule, holderRule, { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('an array given where an envelope of a list goes', () => {
	const { loose } = looseModule({ grammar: 'synth', nodeMap: withIdTables((kindEntries) => makeNodeMap(kindEntries), ID_TABLES).nodeMap, generatedIdTables: ID_TABLES });
	const word = (text: string) => ({ builder: 'buildIdentifier', args: [text] });

	it('builds the inner list of its items, inside the envelope', () => {
		expect(loose.coerceToHolder!({ arguments: ['a', 'b'] })).toMatchObject({
			builder: 'buildHolder',
			args: [{ builder: 'buildTypeArguments', args: [{ builder: 'buildTypeArgumentsElements', args: [word('a'), word('b')] }] }]
		});
	});

	it('of one item builds a list of one, never the item alone', () => {
		expect(loose.coerceToHolder!({ arguments: ['a'] })).toMatchObject({
			args: [{ builder: 'buildTypeArguments', args: [{ builder: 'buildTypeArgumentsElements', args: [word('a')] }] }]
		});
	});
});
