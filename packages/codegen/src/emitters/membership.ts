import type { NodeMap } from '../compiler/types.ts';
import { itemsSlotOf } from '../compiler/model/bare-text.ts';
import { transparentContentKindNames } from '../compiler/model/shared.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { memberKindsOf } from '../compiler/model/supertype-members.ts';
import { expandToConcreteParseKinds } from './shared.ts';

export function membershipKindsOf(names: readonly string[], nodeMap: NodeMap): string[] {
	return [...new Set(expandToConcreteParseKinds(names, nodeMap).flatMap((kind) => memberKindsOf(kind, nodeMap)))];
}

function itemKindsOf(name: string, nodeMap: NodeMap): readonly string[] {
	const kind = nodeMap.nodes.get(name);
	const items = kind === undefined ? undefined : itemsSlotOf(kind, nodeMap);
	if (items === undefined) return [];
	const read = wrapperChainFor(nodeMap, items.holder.kind, items.slot.name)?.slots.at(-1) ?? items.slot;
	return transparentContentKindNames(slotKindNames(read), nodeMap);
}

export function nestsIn(wholes: readonly string[], contents: readonly string[], nodeMap: NodeMap): boolean {
	const held = membershipKindsOf([...contents, ...contents.flatMap((name) => itemKindsOf(name, nodeMap))], nodeMap);
	return membershipKindsOf(wholes, nodeMap).some((kind) => held.includes(kind));
}

export function listNests(list: string, forms: readonly string[], nodeMap: NodeMap): boolean {
	return nestsIn([list, ...forms], itemKindsOf(list, nodeMap), nodeMap);
}
