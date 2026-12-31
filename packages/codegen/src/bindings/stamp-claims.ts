import { AssembledSupertype, storageNodeOf, type VocabularyClaim } from '../compiler/model/node-map.ts';
import { takesNumber } from '../compiler/model/interior.ts';
import type { NodeMap } from '../compiler/types.ts';
import type { BindingFacts, ClaimFact } from './facts.ts';

function claimedText({ predicates }: ClaimFact): string | undefined {
	const [only, ...others] = predicates;
	if (only === undefined || others.length > 0 || only.operator !== 'eq' || only.subject?.up !== 0 || only.subject.down.length > 0) return undefined;
	const [argument, ...more] = only.arguments;
	return argument !== undefined && more.length === 0 && 'text' in argument ? argument.text : undefined;
}

function claimOf(claim: ClaimFact): VocabularyClaim {
	const text = claimedText(claim);
	return { path: claim.vocab, ...(text === undefined ? {} : { text }), ...(claim.value === undefined ? {} : { value: claim.value }) };
}

function heldBy(nodeMap: NodeMap): ReadonlyMap<string, readonly string[]> {
	const holders = new Map<string, string[]>();
	for (const [kind, node] of nodeMap.nodes) {
		const storage = storageNodeOf(node);
		if (!(storage instanceof AssembledSupertype)) continue;
		for (const { node: subtype } of storage.subtypes) holders.set(subtype.kind, [...(holders.get(subtype.kind) ?? []), kind]);
	}
	return holders;
}

export function stampClaims(nodeMap: NodeMap, { claims }: Pick<BindingFacts, 'claims'>): void {
	const own = Map.groupBy(claims.flatMap((claim) => (claim.kind === null ? [] : [{ kind: claim.kind, claim: claimOf(claim) }])), ({ kind }) => kind);
	const holders = heldBy(nodeMap);
	const claimsOf = (kind: string, entered: ReadonlySet<string> = new Set()): readonly VocabularyClaim[] => {
		const held = own.get(kind);
		if (held !== undefined) return held.map(({ claim }) => claim);
		return (holders.get(kind) ?? []).flatMap((holder) => (entered.has(holder) ? [] : claimsOf(holder, new Set([...entered, kind]))));
	};
	for (const [kind, node] of nodeMap.nodes) {
		node.stampClaims(claimsOf(kind));
		if (takesNumber(node)) for (const slot of storageNodeOf(node).slots) slot.stampInNumber();
	}
}
