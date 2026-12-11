import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, PATTERN, STRING, SYMBOL } from '../../types/rule-types.ts'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import {
	AssembledBranch,
	AssembledList,
	AssembledPattern,
	AssembledPunctuation,
	type AssembledNode,
	type SeparatedListElementRule
} from '../../compiler/model/node-map.ts';
import type { RenderRule, SimplifiedRule } from '../../types/rule.ts';
import { flatten } from '../../compiler/flatten.ts';
import {kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

/**
 * Mirrors rust's `_struct_pattern_elements`: a list container whose element
 * admits a configurable kind (`field_pattern`) alongside a parameterless one
 * (`remaining_field_pattern`, the bare `..`).
 *
 * A bare config object in an auto-wrapped array has to be resolved against
 * the ELEMENT kind. Resolving it against the container kind builds a second
 * container inside the first, which is what `_resolveOneBranch` did. The
 * resolution lives in the list's own coercer, which the wrap dispatcher
 * calls, so an array and a direct call share one element resolver.
 */
const ELEMENT_SIMPLIFIED_RULE: SimplifiedRule = { type: SYMBOL, name: 'field_pattern' };
const ELEMENT_RENDER_RULE: RenderRule = { type: SYMBOL, name: 'field_pattern' };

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
			simplifiedRule: ELEMENT_SIMPLIFIED_RULE,
			renderRule: ELEMENT_RENDER_RULE,
			kindEntries: KIND_ENTRIES
		})
	);
	nodes.set('field_pattern', new AssembledBranch('field_pattern', contentRule, contentRule, { kindEntries }));
	nodes.set('remaining_field_pattern', new AssembledPunctuation('remaining_field_pattern', { type: STRING, value: '..' }, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('from() auto-wrapped array elements', () => {
	const emitted = emitFrom({ grammar: 'synth', nodeMap: withIdTables((kindEntries) => makeNodeMap(kindEntries), ID_TABLES).nodeMap, generatedIdTables: ID_TABLES });

	it('resolves a bare element against the element kind, never the container kind', () => {
		expect(emitted).toContain('"_struct_pattern_elements": "field_pattern",');
		expect(emitted).toContain(
			'case "_struct_pattern_elements": return (coerceToStructPatternElements as (...args: unknown[]) => unknown)(...children);'
		);
		expect(emitted).toContain(
			'_resolveKindEnumItems(els, [TSKindId.RemainingFieldPattern], (_v) => _resolveManyBranch<T.FieldPattern | TSKindId.RemainingFieldPattern>(_v, "field_pattern", '
		);
		// The container kind is what produced a container nested in itself.
		expect(emitted).not.toContain('if (_isFromKind(kind)) return _resolveByKind(kind, e);');
	});

	it('passes over a parameterless sibling when naming the element kind', () => {
		// `remaining_field_pattern` is the bare `..` — it takes no config, so
		// it can never be what a bare config object meant, and its presence
		// must not make the element kind ambiguous.
		expect(emitted).not.toContain('"_struct_pattern_elements": "remaining_field_pattern",');
	});

	it('emits the element table unconditionally beside _wrapKindIds', () => {
		// Both are read by the same branch, so a gate admitting one without
		// the other emits a reference to a table that does not exist.
		expect(emitted).toContain('const _wrapKindIds:');
		expect(emitted).toContain('const _wrapElementKinds:');
	});
});
