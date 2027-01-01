import type { NodeMap } from '../types.ts';
import { storageNodeOf } from '../model/node-map.ts';
import { collectGeneratedKindEntries } from '../../dsl/symbol-table.ts';
import { describe, expect, it } from 'vitest';
import { buildRuleCatalog } from '../rule-catalog.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import type { RawGrammar } from '../types.ts';
import { fromForwardsToChildFactory } from '../../emitters/shared.ts';
import { factoryTakesSpreadChildren } from '../model/shared.ts';
import { classifyFactoryShape, isSlotBearingCompound, resolveSingleFieldFactorySlot } from '../model/shared.ts';
import { runTemplateEmitter } from '../../emitters/templates.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';
import { refersTo } from '../../emitters/render-body.ts';

function buildNodeMap(rules: Record<string, unknown>) {
	const { rules: catalogRules, ruleCatalog } = buildRuleCatalog(rules as never);
	const raw: RawGrammar = {
		name: 'synth',
		fileTypes: [],
		rules: catalogRules,
		ruleCatalog,
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [],
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: []
	};
	return assemblePredicted(raw);
}

function getCompound(nodeMap: NodeMap, kind: string) {
	const node = storageNodeOf(nodeMap.nodes.get(kind));
	if (!node || !isSlotBearingCompound(node)) {
		throw new Error(`expected '${kind}' to assemble as a compound`);
	}
	return node;
}

describe('slot structural signals', () => {
	it('treats fieldless slots as unnamed without consulting origin', () => {
		const { nodeMap } = buildNodeMap({
			box: { type: 'SYMBOL', name: 'identifier' },
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const slot = getCompound(nodeMap, 'box').slots[0];
		expect(slot?.fieldName).toBeUndefined();
		expect(slot?.isUnnamed).toBe(true);
	});

	it('projects unnamed-slot parseNames from per-value parseKind, not slot aliasSources', () => {
		const { nodeMap } = buildNodeMap({
			box: {
				type: 'ALIAS',
				content: { type: 'SYMBOL', name: 'interface_body' },
				named: true,
				value: 'object_type'
			},
			interface_body: { type: 'SYMBOL', name: 'identifier' },
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const slot = getCompound(nodeMap, 'box').slots[0];
		expect(slot?.isUnnamed).toBe(true);
		expect(slot?.values.map((value) => value.parseKind?.name)).toEqual(['object_type']);
		expect(slot?.parseNames).toEqual(['object_type']);
	});

	it('resolves the sole slot for the direct surface whether or not it is named', () => {
		// The surface a kind gets is decided by its slot's ARITY, never by
		// whether the slot carries a field name — the model names every slot,
		// falling back to `content` when the grammar gave none. An unnamed
		// sole slot therefore reaches the same direct-value factory a named
		// one does, and `isUnnamed` survives as a wire fact rather than a
		// surface one.
		const { nodeMap } = buildNodeMap({
			box: { type: 'SYMBOL', name: 'identifier' },
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const box = getCompound(nodeMap, 'box');
		const slot = box.slots[0];
		expect(slot?.isUnnamed).toBe(true);
		expect(resolveSingleFieldFactorySlot(box, nodeMap)).toBe(slot);
	});

	it('classifies the child surface from arity, for an unnamed sole slot too', () => {
		const { nodeMap } = buildNodeMap({
			box: { type: 'SYMBOL', name: 'identifier' },
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const box = getCompound(nodeMap, 'box');
		const slot = box.slots[0];
		expect(slot?.isUnnamed).toBe(true);
		// The sole slot holds a single concrete kind, so the shape is the
		// forwarding refinement of 'direct'; the child SURFACE stays 'direct'.
		expect(classifyFactoryShape(box, nodeMap)).toBe('forwarded');
		expect(fromForwardsToChildFactory(box, nodeMap)).toBe(true);
		expect(factoryTakesSpreadChildren(box, nodeMap)).toBe(false);
	});

	it('shared factory classifiers key unnamed-child spread surfaces off isUnnamed', () => {
		const { nodeMap } = buildNodeMap({
			box: {
				type: 'REPEAT1',
				content: { type: 'SYMBOL', name: 'identifier' }
			},
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const box = getCompound(nodeMap, 'box');
		const slot = box.slots[0];
		expect(slot?.isUnnamed).toBe(true);
		expect(classifyFactoryShape(box, nodeMap)).toBe('spread');
		expect(factoryTakesSpreadChildren(box, nodeMap)).toBe(true);
	});

	it('template preservation treats unnamed alias-carried helper slots structurally', () => {
		const { nodeMap, generatedIdTables } = buildNodeMap({
			box: {
				type: 'ALIAS',
				content: { type: 'SYMBOL', name: '_helper' },
				named: true,
				value: 'obj'
			},
			_helper: { type: 'SYMBOL', name: 'identifier' },
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const slot = getCompound(nodeMap, 'box').slots[0];
		expect(slot?.isUnnamed).toBe(true);
		expect(slot?.storageName).toBe('obj');
		const templates = runTemplateEmitter({ grammar: 'synth', nodeMap, kindEntries: collectGeneratedKindEntries(generatedIdTables), joins: NO_JOINS });
		expect(refersTo(templates.bodies.get('box')!, 'obj')).toBe(true);
	});

	it('two unnamed same-kind slots in one branch fire storagename-collision (not silently collapsed)', () => {
		const { nodeMap } = buildNodeMap({
			host: {
				type: 'CHOICE',
				members: [
					{
						type: 'SEQ',
						members: [
							{ type: 'SYMBOL', name: 'identifier' },
							{ type: 'SYMBOL', name: 'op', fieldName: 'op' },
							{ type: 'SYMBOL', name: 'identifier' }
						]
					}
				]
			},
			op: { type: 'STRING', value: '+' },
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const collisionWarnings = nodeMap.assembleWarnings.filter((w) => w.code === 'storagename-collision');
		expect(collisionWarnings).toHaveLength(1);
		expect(collisionWarnings[0]!.details).toMatchObject({ storageName: 'identifier', slotCount: 2 });
	});

	it('the slot a storage-name collision keeps holds the rule ids of the occurrence it drops', () => {
		const { nodeMap } = buildNodeMap({
			host: {
				type: 'SEQ',
				members: [
					{ type: 'SYMBOL', name: 'identifier' },
					{ type: 'STRING', value: '+' },
					{ type: 'SYMBOL', name: 'identifier' }
				]
			},
			identifier: { type: 'PATTERN', value: '[a-z_]\\w*' }
		});
		const occurrences = (nodeMap.normalizedRules!.host as unknown as { members: readonly { name?: string; id: string }[] }).members.filter((member) => member.name === 'identifier').map((member) => member.id);
		expect(occurrences).toHaveLength(2);
		const slots = getCompound(nodeMap, 'host').slots.filter((slot) => slot.storageName === 'identifier');
		expect(slots).toHaveLength(1);
		expect(slots[0]!.sourceRuleIds).toEqual(expect.arrayContaining(occurrences));
	});
});
