import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, FIELD, OPTIONAL, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import {
	AssembledBranch,
	AssembledKeyword,
	AssembledPattern,
	type AssembledNode
} from '../../compiler/model/node-map.ts';
import type { SeqRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';

/**
 * Mirrors rust's real `field_pattern` shape: two optional NAMED marker
 * fields (`ref`, `mutable_specifier`) precede the real unnamed
 * content slot in `node.fields` order. What the loose builder takes for the
 * content must come from that slot, not from whichever field comes first.
 */
function makeFieldPatternNodeMap(withMarkers: boolean, kindEntries: readonly GeneratedKindEntry[]) {
	const markers: SeqRule<'link'>['members'] = [
		{ type: FIELD, name: 'ref', content: { type: OPTIONAL, content: { type: STRING, value: 'ref' } } },
		{
			type: FIELD,
			name: 'mutable_specifier',
			content: { type: OPTIONAL, content: { type: SYMBOL, name: '_mutable_specifier' } }
		}
	];
	const parentRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			...(withMarkers ? markers : []),
			{
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'identifier' },
					{ type: SYMBOL, name: 'field_pattern_named' }
				]
			}
		]
	};
	const nodes = new Map<string, AssembledNode>();
	const parentRender = flatten(parentRule);
	nodes.set('field_pattern', new AssembledBranch('field_pattern', parentRender, parentRender, { kindEntries }));
	nodes.set('_mutable_specifier', new AssembledKeyword('_mutable_specifier', { type: STRING, value: 'mut' }, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set('field_pattern_named', new AssembledPattern('field_pattern_named', { type: PATTERN, value: '.+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

const looseOf = (withMarkers: boolean) => looseModule({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeFieldPatternNodeMap(withMarkers, kindEntries)) }).loose;

describe('the loose builder of a kind with one content slot', () => {
	it('takes every kind of the slot by its text', () => {
		const loose = looseOf(false);

		expect(loose.coerceToFieldPattern!('x')).toMatchObject({ builder: 'buildFieldPattern', args: [{ builder: 'buildIdentifier', args: ['x'] }] });
		expect(loose.coerceToFieldPattern!('X: 1')).toMatchObject({ args: [{ builder: 'buildFieldPatternNamed', args: ['X: 1'] }] });
	});

	it('takes a config where optional markers stand beside the content', () => {
		const loose = looseOf(true);

		expect(loose.coerceToFieldPattern!({ mutableSpecifier: true, content: 'x' })).toMatchObject({ builder: 'buildFieldPattern', args: [{ mutableSpecifier: true, content: { builder: 'buildIdentifier', args: ['x'] } }] });
	});
});
