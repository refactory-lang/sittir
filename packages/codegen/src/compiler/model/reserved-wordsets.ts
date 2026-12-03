import type { NodeMap } from '../types.ts';
import { reservedWordsAdmittedIn } from '../../dsl/symbol-table.ts';
import type { KindEnumEntry } from '../../emitters/kind-discriminant.ts';
import { expandAndDedupeContentTypes, slotAliases, slotKindNames } from '../../emitters/shared.ts';
import { storageNodeOf, AssembledSupertypeEnvelope, aliasesByStorage, type AssembledNonterminal } from './node-map.ts';

export function wordLeafKinds(nodeMap: NodeMap): readonly string[] {
	const word = nodeMap.word ? nodeMap.nodes.get(nodeMap.word) : undefined;
	return word === undefined ? [] : [word.kind, ...(aliasesByStorage(nodeMap).get(word.kindId!) ?? []).map((alias) => alias.kind)];
}

export function holdsWord(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const leaves = wordLeafKinds(nodeMap);
	return expandAndDedupeContentTypes(slotKindNames(slot), nodeMap).some((kind) => leaves.includes(kind));
}

export function stampReservedWordsets(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	const placedUnder = new Map<string, Set<string>>();
	for (const node of nodeMap.nodes.values()) {
		if (node.modelType === 'supertypeEnvelope') continue;
		for (const slot of storageNodeOf(node).slots) {
			for (const alias of slotAliases(slot, nodeMap)) {
				const ids = placedUnder.get(alias.kind) ?? new Set<string>();
				for (const id of slot.reservedWordsets) ids.add(id);
				placedUnder.set(alias.kind, ids);
			}
		}
	}
	const holderIds = new Set<string>();
	for (const node of nodeMap.nodes.values()) {
		const placed = node.modelType === 'supertypeEnvelope' ? placedUnder.get(node.kind) : undefined;
		for (const slot of storageNodeOf(node).slots) {
			slot.effectiveWordsets = placed === undefined ? slot.reservedWordsets : [...placed].sort();
			if (holdsWord(slot, nodeMap)) for (const id of slot.effectiveWordsets) holderIds.add(id);
		}
	}
	const leafIds = [...holderIds].sort();
	const relaxed = new Set(nodeMap.relaxedLiterals ?? []);
	nodeMap.wordLeafReserved = reservedWordsAdmittedIn(nodeMap.reserved, leafIds, kindEntries).filter((text) => !relaxed.has(text));
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			slot.checksReserved = holdsWord(slot, nodeMap) && [...slot.effectiveWordsets!].sort().join('\0') !== leafIds.join('\0');
		}
	}
}
