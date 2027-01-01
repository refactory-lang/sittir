import { NO_JOINS } from '@semmetree/model/join-seams';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, FIELD, OPTIONAL, PATTERN, REPEAT1, SEQ, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { emittedTemplates } from './support/emitted-templates.ts';
import { slot } from '@semmetree/model/render-body';
import { describe, expect, it } from 'vitest';
import { AssembledBranch, AssembledPattern } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import type { NodeMap } from '../../compiler/types.ts';
import type { SeqRule } from '@semmetree/model/rule';
import { emitRenderModule } from '../render-module.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { flatten } from '../../compiler/flatten.ts';
import { nodeRsText } from './node-rs-text.ts';

function makeRepeatedUnnamedChoiceNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	const parentRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{
				type: REPEAT1,
				content: {
					type: CHOICE,
					members: [
						{ type: SYMBOL, name: 'identifier' },
						{ type: SYMBOL, name: 'integer' }
					]
				}
			}
		]
	};
	const nodes = new Map<string, AssembledNode>();
	const parentRender = flatten(parentRule);
	nodes.set('mixed_parent', new AssembledBranch('mixed_parent', parentRender, parentRender, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set('integer', new AssembledPattern('integer', { type: PATTERN, value: '[0-9]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

function makeOptionalUnnamedHelperNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	const helperRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{
				type: FIELD,
				name: 'value',
				content: { type: SYMBOL, name: 'identifier' }
			},
			{ type: SYMBOL, name: 'integer' }
		]
	};
	const parentRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{
				type: OPTIONAL,
				content: { type: SYMBOL, name: '_helper' }
			}
		]
	};
	const nodes = new Map<string, AssembledNode>();
	const parentRender = flatten(parentRule);
	nodes.set('parent_helper', new AssembledBranch('parent_helper', parentRender, parentRender, { kindEntries }));
	const helperRender = flatten(helperRule);
	nodes.set('_helper', new AssembledBranch('_helper', helperRender, helperRender, { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set('integer', new AssembledPattern('integer', { type: PATTERN, value: '[0-9]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('render-module unnamed structural signals', () => {
	it('keeps unnamed repeated choice aliases wired to node storage via isUnnamed', async () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeRepeatedUnnamedChoiceNodeMap);
		const parent = nodeMap.nodes.get('mixed_parent');
		expect(parent?.modelType).toBe('branch');
		if (!parent || parent.modelType !== 'branch') throw new Error('expected mixed_parent branch');
		(parent.slots[0] as unknown as { source: 'grammar' }).source = 'grammar';

		const emitted = await nodeRsText(emitRenderModule(
			'rust',
			emittedTemplates({ mixed_parent: slot('identifier') }),
			nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		));

		expect(parent.slots[0]!.values.every((value) => value.multiplicity === 'nonEmptyArray')).toBe(true);
		expect(emitted).toContain('pub content: ::semmetree_core::NonEmptyVec<::semmetree_core::SlotValue<MixedParentContentNodeSlot>>,');
		expect(emitted).toContain('let identifier = ListView {');
		expect(emitted).toContain('items: node.content(),');
		expect(emitted).not.toContain('items: NO_ITEMS,');
	});

	it('skips hoisting unnamed helper internals even if their source drifts', async () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeOptionalUnnamedHelperNodeMap);
		const helper = nodeMap.nodes.get('_helper');
		expect(helper?.modelType).toBe('branch');
		if (!helper || helper.modelType !== 'branch') throw new Error('expected _helper branch');
		const innerUnnamed = helper.slots.find((slot) => slot.isUnnamed);
		expect(innerUnnamed).toBeDefined();
		(innerUnnamed! as unknown as { source: 'grammar' }).source = 'grammar';

		const emitted = await nodeRsText(emitRenderModule(
			'rust',
			emittedTemplates({ parent_helper: slot('value') }),
			nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		));

		const start = emitted.indexOf('pub struct ParentHelperNode');
		const end = emitted.indexOf('}', start);
		const structBody = emitted.slice(start, end);
		expect(structBody).toContain('pub helper: Option<::semmetree_core::SlotValue<HelperNode>>,');
		expect(structBody).toContain('pub value: Option<::semmetree_core::SlotValue<IdentifierNode>>,');
		expect(structBody).not.toContain('pub integer:');
	});
});
