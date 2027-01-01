import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { AssembledAlias, AssembledList, AuthoredCompound } from '../compiler/model/node-map.ts';
import { isSlotBearingCompound } from '../compiler/model/shared.ts';
import { depthTriviaKinds, triviaKinds, whitespaceTriviaKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { storedTextKinds } from './built-from-text.ts';
import { kindEnumEntryOf } from './kind-discriminant.ts';
import { triviaPositionsOf } from './node-members.ts';

export const recordViewName = (typeName: string): string => `view${typeName}`;

export interface ViewedNode {
	readonly entry: KindEnumEntry;
	readonly node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>;
}

export interface ViewedLeaf {
	readonly entry: KindEnumEntry;
	readonly interior: boolean;
}

export interface ViewedKinds {
	readonly nodes: readonly ViewedNode[];
	readonly leaves: readonly ViewedLeaf[];
}

export function viewedKinds(ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[], shown: { has(kind: string): boolean }): ViewedKinds {
	const { nodeMap } = ctx;
	const nodes = new Map<string, ViewedNode & { readonly exact: boolean }>();
	for (const [kind, node] of nodeMap.nodes) {
		if (!isSlotBearingCompound(node) || !shown.has(kind) || node.kindEntry === undefined) continue;
		const entry = kindEnumEntryOf(node.kindEntry, kindEntries);
		const envelope = node.modelType === 'supertypeEnvelope';
		if (envelope && (entry.parseId ?? entry.id) !== node.aliasTypeId) {
			throw new Error(`viewedKinds: alias envelope '${kind}' has no catalog entry for its type id ${node.aliasTypeId}: the reader stamps that id and nothing could show it`);
		}
		const folded = (node.foldedKinds ?? []).flatMap((member) => kindEntries.filter((own) => own.id === member.kindId && own.member !== entry.member));
		for (const [own, exact] of [[entry, envelope || entry.kind === kind] as const, ...folded.map((own) => [own, true] as const)]) {
			const known = nodes.get(own.member);
			if (known === undefined || (exact && !known.exact)) nodes.set(own.member, { entry: own, node, exact });
		}
	}
	const unread = new Set([...whitespaceTriviaKinds(nodeMap), ...depthTriviaKinds(nodeMap)]);
	const extras = [...triviaKinds(nodeMap)].filter((kind) => !unread.has(kind));
	const leaves = new Map<string, ViewedLeaf>();
	for (const node of [...storedTextKinds(nodeMap, kindEntries).map((stored) => stored.node), ...extras.flatMap((kind) => nodeMap.nodes.get(kind) ?? [])]) {
		if (node.kindEntry === undefined) continue;
		const entry = kindEnumEntryOf(node.kindEntry, kindEntries);
		if (nodes.has(entry.member) || leaves.has(entry.member)) continue;
		leaves.set(entry.member, { entry, interior: triviaPositionsOf(node.kind, ctx) === undefined });
	}
	return { nodes: [...nodes.values()], leaves: [...leaves.values()] };
}
