import { describe, expect, it } from 'vitest';
import {
	ALIAS_KEYS,
	COMPOUND_KEYS,
	ENUM_KEYS,
	KEYWORD_KEYS,
	LIST_KEYS,
	NODE_MAP_KEYS,
	PATTERN_KEYS,
	PUNCTUATION_KEYS,
	SLOT_KEYS,
	SUPERTYPE_KEYS,
	type AliasShape,
	type CompoundShape,
	type EnumShape,
	type KeywordShape,
	type ListShape,
	type NodeMapShape,
	type PatternShape,
	type PunctuationShape,
	type SlotShape,
	type SupertypeShape
} from '@semmetree/model/node-model';
import { compileGrammar } from '../../compile.ts';
import { grammarPackage } from '../../../grammars.ts';
import type { NodeMap } from '../../types.ts';
import type {
	AssembledAlias,
	AssembledBranch,
	AssembledEnum,
	AssembledKeyword,
	AssembledList,
	AssembledLexedPattern,
	AssembledNonterminal,
	AssembledPattern,
	AssembledPolymorph,
	AssembledPunctuation,
	AssembledSupertype,
	AssembledSupertypeEnvelope
} from '../node-map.ts';

type Holds<Held, Shape> = Exclude<keyof Shape, keyof Held> extends never ? true : never;

const classesHoldTheirShapes: [
	Holds<AssembledNonterminal, SlotShape>,
	Holds<AssembledBranch, CompoundShape>,
	Holds<AssembledLexedPattern, CompoundShape>,
	Holds<AssembledPolymorph, CompoundShape>,
	Holds<AssembledSupertypeEnvelope, CompoundShape>,
	Holds<AssembledPattern, PatternShape>,
	Holds<AssembledKeyword, KeywordShape>,
	Holds<AssembledPunctuation, PunctuationShape>,
	Holds<AssembledEnum, EnumShape>,
	Holds<AssembledSupertype, SupertypeShape>,
	Holds<AssembledList, ListShape>,
	Holds<AssembledAlias, AliasShape>,
	Holds<NodeMap, NodeMapShape>
] = [true, true, true, true, true, true, true, true, true, true, true, true, true];

const listed = (list: { readonly required: readonly string[]; readonly optional: readonly string[] }): readonly string[] => [...list.required, ...list.optional];

const keysByModelType: Record<string, readonly string[]> = {
	branch: listed(COMPOUND_KEYS),
	lexedPattern: listed(COMPOUND_KEYS),
	envelope: listed(COMPOUND_KEYS),
	polymorph: listed(COMPOUND_KEYS),
	supertypeEnvelope: listed(COMPOUND_KEYS),
	pattern: listed(PATTERN_KEYS),
	keyword: listed(KEYWORD_KEYS),
	punctuation: listed(PUNCTUATION_KEYS),
	enum: listed(ENUM_KEYS),
	supertype: listed(SUPERTYPE_KEYS),
	list: listed(LIST_KEYS),
	alias: listed(ALIAS_KEYS)
};

describe('the node model classes hold their shapes', () => {
	it('names every shape member on its class, in the type system', () => {
		expect(classesHoldTheirShapes.every(Boolean)).toBe(true);
	});

	it('holds every member of its shape on each node, slot and map python compiles', async () => {
		const { nodeMap } = await compileGrammar({ package: grammarPackage('python') });
		const missing: string[] = [];
		for (const key of listed(NODE_MAP_KEYS)) if (!(key in nodeMap)) missing.push(`map.${key}`);
		for (const node of nodeMap.nodes.values()) {
			for (const key of keysByModelType[node.modelType]!) if (!(key in node)) missing.push(`${node.kind}.${key}`);
			if (node.modelType === 'alias') continue;
			for (const slot of node.slots) for (const key of listed(SLOT_KEYS)) if (!(key in slot)) missing.push(`${node.kind}.${slot.name}.${key}`);
		}
		expect(missing).toEqual([]);
	});
});
