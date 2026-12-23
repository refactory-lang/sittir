import type { NodeMap } from '../types.ts';
import { foldedKindOf, canonicalSeparatedListField } from './node-map.ts';
import type { KindEnumEntry } from './kind-discriminant.ts';
import type { AssembledNode, AssembledNonterminal } from './node-map.ts';
import { bareValueSlot, fromBareInput, transparentContentKindNames, classifyKindsForResolver } from './shared.ts';
import { classifyFromEmission } from './shared.ts';
import { AssembledList, AssembledEnvelope, AssembledEnum, isNodeRef, storageKindIdByNameOf, storageKindOfRef, storageNodeOf } from './node-map.ts';
import type { NodeOrTerminal } from './node-map.ts';
import { expandAndDedupeContentTypes, slotKindNames } from './slot-kinds.ts';

export function transparentEnvelopeTextLeaves(node: AssembledNode, nodeMap: NodeMap): readonly string[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledEnvelope) || !(node.modelType === 'supertypeEnvelope' || (storageNodeOf(node).modelType === 'envelope' && node.surfaceHidden))) return [];
	if (node.fromFunctionName === undefined || nodeStorage.slots.length !== 1) return [];
	return slotResolverKinds(nodeStorage.slots[0]!, nodeMap).leafKinds;
}

export function slotResolverKinds(field: { values: readonly NodeOrTerminal[] }, nodeMap: NodeMap): ReturnType<typeof classifyKindsForResolver> {
	return classifyKindsForResolver(expandAndDedupeContentTypes(slotKindNames(field), nodeMap, storageKindIdByNameOf(field)), nodeMap);
}

export function bareNodeKindsOf(slot: { values: readonly NodeOrTerminal[] }, nodeMap: NodeMap): readonly string[] | undefined {
	const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
	const own = new Set([...leafKinds, ...branchKinds]);
	if (own.size < 2) return undefined;
	const bare = new Set(branchKinds.flatMap((branch) => [...(nodeMap.nodes.get(branch)?.bareAccepts ?? [])]));
	return [...bare].filter((kind) => {
		const node = nodeMap.nodes.get(kind);
		if (own.has(kind) || node === undefined || storageNodeOf(node).storage === 'kindId') return false;
		const taker = soleTakerOf(kind, branchKinds, nodeMap);
		return taker !== undefined && placesNode(taker, kind, nodeMap, new Set());
	});
}

function soleTakerOf(kind: string, branches: readonly string[], nodeMap: NodeMap): string | undefined {
	const takers = branches.filter((branch) => nodeMap.nodes.get(branch)?.bareAccepts?.has(kind) === true);
	return takers.length === 1 ? takers[0] : undefined;
}

function placesNode(holder: string, kind: string, nodeMap: NodeMap, entered: ReadonlySet<string>): boolean {
	const own = bareSlotKinds(holder, nodeMap) ?? [];
	if (own.includes(kind)) return true;
	if (entered.has(holder)) return false;
	const { branchKinds, leafKinds } = classifyKindsForResolver([...own], nodeMap);
	const next = branchKinds.length === 1 && leafKinds.length === 0 ? branchKinds[0] : soleTakerOf(kind, branchKinds, nodeMap);
	return next !== undefined && placesNode(next, kind, nodeMap, new Set([...entered, holder]));
}

export function bareSlotOf(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	switch (fromBareInput(node, nodeMap)) {
		case 'value':
			return bareValueSlot(node, nodeMap);
		case 'elements':
			return canonicalSeparatedListField(storageNodeOf(node) as AssembledList);
		case null:
			return undefined;
	}
}

export function bareSlotKinds(kind: string, nodeMap: NodeMap): readonly string[] | undefined {
	const node = nodeMap.nodes.get(kind);
	const slot = node === undefined ? undefined : bareSlotOf(node, nodeMap);
	if (slot === undefined) return undefined;
	const slotKinds =
		node !== undefined && storageNodeOf(node) instanceof AssembledList ? transparentContentKindNames(slotKindNames(slot), nodeMap) : slotKindNames(slot);
	return expandAndDedupeContentTypes(slotKinds, nodeMap);
}

export function bareAcceptClosure(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): Map<string, ReadonlySet<string>> {
	const acceptedBy = (kind: string, seen: Set<string>): Set<string> => {
		const names = new Set<string>();
		if (seen.has(kind)) return names;
		seen.add(kind);
		const node = nodeMap.nodes.get(kind);
		const slot = node === undefined ? undefined : bareSlotOf(node, nodeMap);
		for (const admitted of bareSlotKinds(kind, nodeMap) ?? []) {
			names.add(admitted);
			const admittedNode = nodeMap.nodes.get(admitted);
			const admittedStorage = admittedNode === undefined ? undefined : storageNodeOf(admittedNode);
			if (admittedStorage instanceof AssembledEnum) for (const member of admittedStorage.resolvedKinds) names.add(member);
			if (storageNodeOf(admittedNode)?.foldsFixedWord === true) continue;
			const held = (slot?.values ?? []).flatMap((value) => (isNodeRef(value) && storageKindOfRef(value.node) === admitted ? [foldedKindOf(value)?.kind ?? admitted] : []));
			for (const member of held.length === 0 ? [admitted] : new Set(held)) for (const inner of acceptedBy(member, seen)) names.add(inner);
		}
		return names;
	};
	const out = new Map<string, ReadonlySet<string>>();
	for (const [kind, node] of nodeMap.nodes) {
		if (classifyFromEmission(kind, node, { nodeMap, kindEntries }) !== 'emit') continue;
		if (fromBareInput(node, nodeMap) === null) continue;
		out.set(kind, acceptedBy(kind, new Set()));
	}
	return out;
}
