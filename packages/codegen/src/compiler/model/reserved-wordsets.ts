import type { NodeMap } from '../types.ts';
import { reservedWordsAdmittedIn } from '../../dsl/symbol-table.ts';
import type { KindEnumEntry } from '../../emitters/kind-discriminant.ts';
import { expandAndDedupeContentTypes, slotKindNames } from '../../emitters/shared.ts';
import { storageNodeOf, aliasesByStorage, type AssembledNonterminal } from './node-map.ts';

export function wordLeafKinds(nodeMap: NodeMap): readonly string[] {
	const word = nodeMap.word ? nodeMap.nodes.get(nodeMap.word) : undefined;
	return word === undefined ? [] : [word.kind, ...(aliasesByStorage(nodeMap).get(word.kindId!) ?? []).map((alias) => alias.kind)];
}

export function relaxedKeywordsOf(nodeMap: NodeMap): readonly string[] {
	return [...new Set([...nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots.flatMap((slot) => slot.values.flatMap((value) => value.relaxedKeywords ?? []))))];
}

export function relaxedWordTexts(nodeMap: NodeMap): readonly string[] {
	const fixed = nodeMap.word === null || nodeMap.word === undefined ? [] : (nodeMap.fixedNameLiterals?.[nodeMap.word] ?? []);
	return [...new Set([...relaxedKeywordsOf(nodeMap), ...fixed])];
}

export function holdsWord(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const leaves = wordLeafKinds(nodeMap);
	return expandAndDedupeContentTypes(slotKindNames(slot), nodeMap).some((kind) => leaves.includes(kind));
}

export function stampReservedWordsets(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	const holderIds = new Set<string>();
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			const referenced = [...new Set(slot.values.flatMap((value) => value.reservedWordsets ?? []))].sort();
			slot.effectiveWordsets = referenced.length === 0 ? slot.reservedWordsets : referenced;
			if (holdsWord(slot, nodeMap)) for (const id of slot.effectiveWordsets) holderIds.add(id);
		}
	}
	const leafIds = [...holderIds].sort();
	const relaxed = new Set(relaxedKeywordsOf(nodeMap));
	nodeMap.wordLeafReserved = reservedWordsAdmittedIn(nodeMap.reserved, leafIds, kindEntries).filter((text) => !relaxed.has(text));
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			slot.checksReserved = holdsWord(slot, nodeMap) && [...slot.effectiveWordsets!].sort().join('\0') !== leafIds.join('\0');
		}
	}
}
