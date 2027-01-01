import type { RenderRule } from '@semmetree/model/rule';
import { withGeneratedIdTablesNode } from '../../__tests__/helpers/node-map-fixtures.ts';
import { describe, it, expect } from 'vitest';
import { constsEmitInput } from '../consts.ts';
import type { NodeMap } from '../../compiler/types.ts';
import { CHOICE, PATTERN, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import {
	AssembledBranch,
	AssembledPattern,
	AssembledKeyword,
	AssembledPunctuation,
	AssembledEnum,
	type AssembledNode
} from '../../compiler/model/node-map.ts';

const BODY: RenderRule = { type: SYMBOL, name: 'x' };

function makeNodeMap(nodes: [string, AssembledNode][]): NodeMap {
	return {
		name: 'test',
		root: null,
		displayUnions: new Map(),
		fixedNameLiterals: {},
		reparseHosts: null,
		fileTypes: [],
		irSurface: undefined!,
		layout: new Set(),
		spelledTrivia: null,
		reservedWordsets: {},
		relaxedKeywords: {},
		polymorphVariants: {},
		fieldAliasMap: {},
		nodes: new Map(nodes),
		nodeByRuleId: new Map(),
		nodeByKindId: new Map(),
		normalizedRules: Object.fromEntries(nodes.map(([kind]) => [kind, BODY])),
		slotByRuleId: new Map(),
		signatures: { signatures: new Map() },
	};
}

describe('constsEmitInput', () => {
	it('emits no kind lists, value lists or id tables', () => {
		const nodeMap = makeNodeMap([
			['function_item', withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('function_item', BODY, BODY, { kindEntries, slots: [] }))],
			['identifier', withGeneratedIdTablesNode((kindEntries) => new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }))],
			['fn', withGeneratedIdTablesNode((kindEntries) => new AssembledKeyword('fn', { type: STRING, value: 'fn' }, { kindEntries }))],
			['+', withGeneratedIdTablesNode((kindEntries) => new AssembledPunctuation('+', { type: STRING, value: '+' }, { kindEntries }))],
			[
				'visibility',
				withGeneratedIdTablesNode((kindEntries) => new AssembledEnum('visibility', { type: CHOICE, members: [{ type: STRING, value: 'pub' }, { type: STRING, value: 'crate' }] }, { kindEntries }))
			]
		]);
		const input = constsEmitInput({ grammar: 'test', nodeMap });
		expect(Object.keys(input).sort()).toEqual(['innerKinds']);
	});
});
