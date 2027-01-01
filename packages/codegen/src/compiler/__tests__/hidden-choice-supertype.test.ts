import { stampConfigFacts } from '../model/node-map.ts';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import type { RawGrammar } from '../types.ts';
import { linkPredicted } from '../../__tests__/helpers/linked.ts';
import { normalizeGrammar } from '../normalize.ts';
import { assemble, AssembleCtx } from '../assemble.ts';
import { AbstractAssembledCompound, AssembledSupertype } from '../model/node-map.ts';
import { slotKindNames } from '../model/slot-kinds.ts';

function buildNodeMap(rules: Record<string, Rule<'evaluate'>>) {
	const raw: RawGrammar = {
		name: 'synth',
		fileTypes: [],
		rules,
		ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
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
	const nodeMap = assemble(AssembleCtx.from(normalizeGrammar(linkPredicted(raw))));
	stampConfigFacts(nodeMap.nodes.values());
	return nodeMap;
}

describe('hidden choice-of-kinds rules are supertypes', () => {
	it('survives link inlining and assembles as a supertype; references stay inlined', () => {
		const nodeMap = buildNodeMap({
			source: {
				type: SEQ,
				members: [
					{
						type: FIELD,
						name: 'statements',
						content: { type: REPEAT, content: { type: SYMBOL, name: '_stmt' } }
					}
				]
			},
			_stmt: {
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'a_stmt' },
					{ type: SYMBOL, name: 'b_stmt' }
				]
			},
			a_stmt: {
				type: SEQ,
				members: [
					{ type: STRING, value: 'a' },
					{ type: FIELD, name: 'x', content: { type: SYMBOL, name: 'ident' } }
				]
			},
			b_stmt: {
				type: SEQ,
				members: [
					{ type: STRING, value: 'b' },
					{ type: FIELD, name: 'x', content: { type: SYMBOL, name: 'ident' } }
				]
			},
			ident: { type: PATTERN, value: '[a-z]+' }
		});

		const node = nodeMap.nodes.get('_stmt');
		expect(node).toBeInstanceOf(AssembledSupertype);
		expect([...(node as AssembledSupertype).subtypeNames].sort()).toEqual(['a_stmt', 'b_stmt']);

		const source = nodeMap.nodes.get('source') as AbstractAssembledCompound;
		expect(source).toBeInstanceOf(AbstractAssembledCompound);
		expect(slotKindNames(source.soleSlot!).sort()).toEqual(['a_stmt', 'b_stmt']);
	});

	it('a visible kind with a choice body stays a compound', () => {
		const nodeMap = buildNodeMap({
			source: {
				type: SEQ,
				members: [{ type: FIELD, name: 'value', content: { type: SYMBOL, name: 'wrapper' } }]
			},
			wrapper: {
				type: CHOICE,
				members: [
					{ type: SYMBOL, name: 'a_leaf' },
					{ type: SYMBOL, name: 'b_leaf' }
				]
			},
			a_leaf: { type: PATTERN, value: '[a-z]+' },
			b_leaf: { type: PATTERN, value: '[0-9]+' }
		});
		expect(nodeMap.nodes.get('wrapper')).toBeInstanceOf(AbstractAssembledCompound);
	});
});
