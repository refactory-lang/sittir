import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, PATTERN, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { looseModule, type BuilderCall } from '../../__tests__/helpers/loose-module.ts';
import {
	AssembledBranch,
	AssembledList,
	AssembledPattern,
	AssembledPunctuation,
	type AssembledNode,
	type SeparatedListElementRule
} from '../../compiler/model/node-map.ts';
import type { RenderRule, SimplifiedRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import {kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

/**
 * Mirrors rust's `_struct_pattern_elements`: a list container whose element admits a configurable kind
 * (`field_pattern`) alongside a parameterless one (`remaining_field_pattern`, the bare `..`). A bare config among its
 * items is a config of the element, never of the container.
 */
const LIST_RULE: SeparatedListElementRule = {
	type: CHOICE,
	members: [
		{ type: SYMBOL, name: 'field_pattern' },
		{ type: SYMBOL, name: 'remaining_field_pattern' }
	],
	multiplicity: 'nonEmptyArray',
	separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
};

const KIND_ENTRIES: KindEnumEntry[] = [
	{ id: 1, lexicalRank: 1, kind: '_struct_pattern_elements', member: 'StructPatternElements' },
	{ id: 2, lexicalRank: 2, kind: 'field_pattern', member: 'FieldPattern' },
	{ id: 3, lexicalRank: 3, kind: 'remaining_field_pattern', member: 'RemainingFieldPattern' },
	{ id: 4, lexicalRank: 4, kind: 'identifier', member: 'Identifier' },
	{ id: 5, lexicalRank: 5, kind: 'comma', member: 'Comma', symbolName: ',', literalText: ',', anon: true }
];
const ID_TABLES = kindIdTablesOf(KIND_ENTRIES);

function makeNodeMap(kindEntries: readonly GeneratedKindEntry[]) {
	const contentRule = flatten({ type: SYMBOL, name: 'identifier' });
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'_struct_pattern_elements',
		new AssembledList('_struct_pattern_elements', LIST_RULE, { kindEntries }, {
			separatorRule: undefined,
			simplifiedRule: LIST_RULE as SimplifiedRule,
			renderRule: LIST_RULE as RenderRule,
			kindEntries: KIND_ENTRIES
		})
	);
	nodes.set('field_pattern', new AssembledBranch('field_pattern', contentRule, contentRule, { kindEntries }));
	nodes.set('remaining_field_pattern', new AssembledPunctuation('remaining_field_pattern', { type: STRING, value: '..' }, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('an item of a list whose element is one configurable kind beside a fixed token', () => {
	const { loose, kinds } = looseModule({ grammar: 'synth', nodeMap: withIdTables((kindEntries) => makeNodeMap(kindEntries), ID_TABLES).nodeMap, generatedIdTables: ID_TABLES });
	const items = (...given: unknown[]) => (loose.coerceToStructPatternElements!(...given) as BuilderCall).args.slice(1);

	it('is a config of the element kind, never of the list', () => {
		expect(items({ identifier: 'a' })).toEqual([{ builder: 'buildFieldPattern', args: [{ builder: 'buildIdentifier', args: ['a'] }] }]);
		expect(items([{ identifier: 'a' }, { identifier: 'b' }])).toHaveLength(2);
	});

	it('is the fixed token given by its kind id', () => {
		expect(items({ identifier: 'a' }, kinds.RemainingFieldPattern)[1]).toBe(kinds.RemainingFieldPattern);
	});
});
