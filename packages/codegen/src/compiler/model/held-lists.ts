import type { NodeMap } from '../types.ts';
import { AbstractAssembledCompound, AssembledList, concreteKindsOf, isMultiple, isRequired, kindsOf, slotMinimum, storageNodeOf, type AssembledNode, type AssembledNonterminal } from './node-map.ts';
import { isListKind } from './bare-text.ts';
import { arrayKindAt, itemSlotAt, kindsTakenAlone, nodePlacementsAt, placedSlotOf, wrapsChildren } from './from.ts';
import { classifyChildFactorySurface, classifyFactoryShape, factoryTakesSpreadChildren, forwardedTargetKind, soleSlotFacts } from './shared.ts';
import { slotKindNames } from './slot-kinds.ts';
import { isListHop, wrapperChainFor, type WrapperChain } from './wrapper-chain.ts';

export interface HoistedList {
	readonly holder: AssembledNonterminal;
	readonly kind: AssembledNode;
	readonly wrappers: readonly AssembledNode[];
	readonly emptied: readonly AssembledNode[] | undefined;
	readonly forms?: readonly AssembledNode[];
}

export function itemsWrapped(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const chain = wrapperChainFor(nodeMap, node.kind, slot.name);
	if (chain === undefined) return false;
	const list = chain.storage.findIndex((kind) => { const found = nodeMap.nodes.get(kind); return found !== undefined && storageNodeOf(found) instanceof AssembledList; });
	return list >= 0 && list < chain.storage.length - 1;
}

export function buildsFromItems(kind: AssembledNode, nodeMap: NodeMap): boolean {
	return isListKind(kind, nodeMap) || (kind.rawFactoryName !== undefined && factoryTakesSpreadChildren(kind, nodeMap) && soleSlotFacts(kind, nodeMap)?.multiple === true);
}

export function listKindAt(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const kind = isMultiple(slot) ? undefined : arrayKindAt(slot, nodeMap);
	return kind !== undefined && buildsFromItems(kind, nodeMap) ? kind : undefined;
}

export function chainReadsAsList(nodeMap: NodeMap, chain: WrapperChain, slot: AssembledNonterminal): boolean {
	const last = chain.slots[chain.slots.length - 1]!;
	return (
		isMultiple(slot) ||
		kindsOf(last).some((name) => storageNodeOf(nodeMap.nodes.get(name)) instanceof AssembledList) ||
		chain.storage.some((_, hop) => isListHop(nodeMap, chain, hop)) ||
		(!isRequired(last) && arrayKindAt(last, nodeMap) !== undefined)
	);
}

export function hoistedListKind(
	node: AssembledNode,
	slot: AssembledNonterminal,
	nodeMap: NodeMap
): HoistedList | undefined {
	const chain = wrapperChainFor(nodeMap, node.kind, slot.name);
	if (chain === undefined || itemsWrapped(node, slot, nodeMap)) return undefined;
	const wrappers = chain.storage.map((name) => nodeMap.nodes.get(name)!);
	const optional = chain.slots.findIndex((link) => !isRequired(link));
	const emptiedAbove = (held: number): readonly AssembledNode[] | undefined => (optional < 0 || optional >= held ? undefined : wrappers.slice(0, optional + 1));
	const last = wrappers[wrappers.length - 1]!;
	if (buildsFromItems(last, nodeMap)) return { holder: chain.slots[wrappers.length - 2] ?? slot, kind: last, wrappers: wrappers.slice(0, -1), emptied: emptiedAbove(wrappers.length - 1) };
	const held = chain.slots[chain.slots.length - 1]!;
	const kind = listKindAt(held, nodeMap);
	if (kind === undefined) return undefined;
	const own = storageNodeOf(last).slots.find((candidate) => candidate.name === held.name)!;
	const forms = slotKindNames(held).map((name) => nodeMap.nodes.get(name)).filter((candidate): candidate is AssembledNode => candidate !== undefined && candidate !== kind);
	return { holder: held, kind, wrappers, emptied: emptiedAbove(wrappers.length), ...(slotKindNames(own).length > 1 ? { forms } : {}) };
}

export function holdsOwnKind(node: AssembledNode | undefined, nodeMap: NodeMap): boolean {
	if (node === undefined) return false;
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound)) return false;
	const slot = nodeStorage.soleSlot;
	if (slot === undefined) return false;
	const heldBy = (held: AssembledNonterminal): string[] => slotKindNames(held).flatMap((kind) => concreteKindsOf(kind, nodeMap));
	const held = heldBy(slot);
	if (held.includes(node.kind)) return true;
	const forwarded = forwardedTargetKind(node, nodeMap);
	return held.some((kind) => {
		const child = nodeMap.nodes.get(kind);
		const childStorage = child === undefined ? undefined : storageNodeOf(child);
		const takesItsElements =
			childStorage instanceof AssembledList ||
			(childStorage instanceof AbstractAssembledCompound && kind === forwarded && classifyFactoryShape(childStorage, nodeMap) === 'spread');
		const element = takesItsElements ? childStorage.soleSlot : undefined;
		return element !== undefined && heldBy(element).includes(node.kind);
	});
}

export function nestsInArray(list: AssembledNode, nodeMap: NodeMap): boolean {
	if (holdsOwnKind(list, nodeMap)) return true;
	const content = placedSlotOf(list.kind, nodeMap);
	const items = content === undefined ? undefined : itemSlotAt(content, nodeMap);
	if (items === undefined || slotMinimum(items) === 2) return false;
	const placed = nodePlacementsAt(items, nodeMap).find(({ kind }) => kind === list.kind);
	return placed !== undefined && kindsTakenAlone(nodeMap).get(placed.taker)?.has(list.kind) === true;
}

export function aloneInArray(list: AssembledNode, nodeMap: NodeMap, spread = false, within: ReadonlySet<AssembledNode> = new Set()): readonly string[] {
	if (within.has(list)) return [];
	const own = nestsInArray(list, nodeMap) ? [] : [list.kind];
	if (classifyChildFactorySurface(list, nodeMap) !== 'direct') return own;
	const content = placedSlotOf(list.kind, nodeMap);
	const inner = content === undefined || isMultiple(content) ? undefined : arrayKindAt(content, nodeMap);
	const held = inner === undefined || !wrapsChildren(inner, nodeMap) ? [] : aloneInArray(inner, nodeMap, false, new Set([...within, list]));
	return spread ? [...own, ...held] : held;
}
