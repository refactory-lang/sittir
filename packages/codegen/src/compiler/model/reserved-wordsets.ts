import type { NodeMap } from '../types.ts';
import { reservedInEvery, type GeneratedKindEntry } from '../../dsl/symbol-table.ts';

import { storageNodeOf, storageKindOfRef, aliasesByStorage, isNodeRef, AssembledPattern, AssembledSupertype, type AssembledNonterminal, type NodeOrTerminal } from './node-map.ts';
import { anchoredLeafRegex } from './leaf-pattern.ts';
import { expandAndDedupeContentTypes, slotKindNames } from './slot-kinds.ts';

export const GLOBAL_WORDSET = 'global';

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

function relaxedIn(nodeMap: NodeMap, fact: 'relaxedKeywords' | 'relaxedTokens'): readonly string[] {
	return [...new Set([...nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots.flatMap((slot) => slot.values.flatMap((value) => value[fact] ?? []))))];
}

export const relaxedKeywordsOf = (nodeMap: NodeMap): readonly string[] => relaxedIn(nodeMap, 'relaxedKeywords');

export const relaxedTokensOf = (nodeMap: NodeMap): readonly string[] => relaxedIn(nodeMap, 'relaxedTokens');

export function relaxedWordTexts(nodeMap: NodeMap): readonly string[] {
	const fixed = nodeMap.word === null || nodeMap.word === undefined ? [] : (nodeMap.fixedNameLiterals?.[nodeMap.word] ?? []);
	return [...new Set([...relaxedKeywordsOf(nodeMap), ...fixed])];
}

export function holdsWord(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const leaves = wordLeafKinds(nodeMap);
	return expandAndDedupeContentTypes(slotKindNames(slot), nodeMap).some((kind) => leaves.includes(kind));
}

export function reservedPatternOf(nodeMap: Pick<NodeMap, 'nodes'>, token: string): RegExp | undefined {
	const storage = storageNodeOf(nodeMap.nodes.get(token));
	return storage instanceof AssembledPattern ? anchoredLeafRegex(token, storage.textPattern) : undefined;
}

export function stampReservedWordsets(nodeMap: NodeMap, kindEntries: readonly GeneratedKindEntry[]): void {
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
	nodeMap.wordLeafReserved = reservedInEvery(nodeMap.reserved, leafIds, kindEntries).words.filter((text) => !relaxed.has(text));
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			if (!holdsWord(slot, nodeMap)) continue;
			const admitted = reachedRelaxedKeywords(slot.values, nodeMap);
			const { words, nonLiteral } = reservedInEvery(nodeMap.reserved, slot.effectiveWordsets!, kindEntries);
			slot.reservedWords = words.filter((text) => !admitted.has(text));
			const tokens = nonLiteral.filter((name) => reservedPatternOf(nodeMap, name) !== undefined);
			if (tokens.length > 0) slot.reservedTokens = tokens;
		}
	}
}
