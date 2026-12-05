import type { NodeMap } from '../types.ts';
import { reservedWordsAdmittedIn } from '../../dsl/symbol-table.ts';
import type { KindEnumEntry } from '../../emitters/kind-discriminant.ts';
import { expandAndDedupeContentTypes, slotKindNames } from '../../emitters/shared.ts';
import { storageNodeOf, storageKindOfRef, aliasesByStorage, isNodeRef, AssembledSupertype, type AssembledNonterminal, type NodeOrTerminal } from './node-map.ts';

export function wordLeafKinds(nodeMap: NodeMap): readonly string[] {
	const word = nodeMap.word ? nodeMap.nodes.get(nodeMap.word) : undefined;
	return word === undefined ? [] : [word.kind, ...(aliasesByStorage(nodeMap).get(word.kindId!) ?? []).map((alias) => alias.kind)];
}

function reachedRelaxedKeywords(values: readonly NodeOrTerminal[], nodeMap: NodeMap): ReadonlySet<string> {
	const texts = new Set<string>();
	const visited = new Set<string>();
	function visit(value: NodeOrTerminal): void {
		for (const text of value.relaxedKeywords ?? []) texts.add(text);
		if (!isNodeRef(value)) return;
		const kind = storageKindOfRef(value.node);
		if (visited.has(kind)) return;
		visited.add(kind);
		const node = nodeMap.nodes.get(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		if (storage instanceof AssembledSupertype) storage.subtypes.forEach(visit);
	}
	values.forEach(visit);
	return texts;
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
	const leaf = new Set(nodeMap.wordLeafReserved);
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			if (!holdsWord(slot, nodeMap)) continue;
			const admitted = reachedRelaxedKeywords(slot.values, nodeMap);
			const words = reservedWordsAdmittedIn(nodeMap.reserved, slot.effectiveWordsets!, kindEntries).filter((text) => !admitted.has(text));
			slot.reservedWords = words.every((text) => leaf.has(text)) ? undefined : words;
		}
	}
}
