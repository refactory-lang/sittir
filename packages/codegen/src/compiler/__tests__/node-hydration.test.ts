import { foldOf } from '../../dsl/annotations.ts';
import { describe, expect, it } from 'vitest';
import * as ruleTypes from '../../types/rule-types.ts'; // @rule-type-consts
import { AssembledNodeBase, type AssembledList, type AssembledNode } from '../model/node-map.ts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';

const RULE_TYPES = new Set<string>(Object.values(ruleTypes));

const isRule = (value: object): boolean => 'type' in value && 'id' in value && typeof value.type === 'string' && RULE_TYPES.has(value.type);

function ruleObjectsReachableFrom(node: AssembledNode): string[] {
	const found: string[] = [];
	const seen = new Set<object>();
	const walk = (value: unknown, path: string): void => {
		if (typeof value !== 'object' || value === null || seen.has(value)) return;
		if (value !== node && value instanceof AssembledNodeBase) return;
		seen.add(value);
		if (isRule(value)) {
			found.push(`${node.kind}${path}`);
			return;
		}
		if (value instanceof Map || value instanceof Set) {
			for (const [key, entry] of value.entries()) walk(entry, `${path}[${String(key)}]`);
			return;
		}
		for (const [key, entry] of Object.entries(value)) walk(entry, `${path}.${key}`);
	};
	walk(node, '');
	return found;
}

export function deletedMembers(node: AssembledNodeBase, list: AssembledList): unknown[] {
	return [
		// @ts-expect-error a node holds no render rule
		node.renderRule,
		// @ts-expect-error a node holds no simplified rule
		node.simplifiedRule,
		// @ts-expect-error a node holds no rule
		node.rule,
		// @ts-expect-error a list holds its separator's kind names, not its rule
		list.separatorRule,
		// @ts-expect-error a node is no rule, so no annotation helper reads it
		foldOf(node)
	];
}

describe('a hydrated node', () => {
	it.each(['typescript', 'rust', 'python'])('holds no rule tree on any node, slot or value of %s', async (grammar) => {
		const { nodeMap } = await emitReadyModel(grammar);
		expect([...nodeMap.nodes.values()].flatMap(ruleObjectsReachableFrom)).toEqual([]);
	}, FULL_PIPELINE_TIMEOUT);
});
