import { AssembledSupertype, storageNodeOf, type VocabularyClaim } from '../compiler/model/node-map.ts';
import { takesNumber } from '../compiler/model/interior.ts';
import type { NodeMap } from '../compiler/types.ts';
import type { BindingFacts, ClaimFact } from './facts.ts';
import { isDefaultForm, type Vocabulary } from './vocabulary.ts';

function claimedText({ predicates }: ClaimFact): string | undefined {
	const [only, ...others] = predicates;
	if (only === undefined || others.length > 0 || only.operator !== 'eq' || only.subject?.up !== 0 || only.subject.down.length > 0) return undefined;
	const [argument, ...more] = only.arguments;
	return argument !== undefined && more.length === 0 && 'text' in argument ? argument.text : undefined;
}

function slotsNamedIn(slots: BindingFacts['slots']): ReadonlyMap<string, Readonly<Record<string, string>>> {
	const renamed = slots.flatMap((slot) => (slot.route === 'rename' && slot.field !== null && slot.field !== slot.name ? [{ owner: slot.owner, name: slot.name, field: slot.field }] : []));
	return new Map([...Map.groupBy(renamed, ({ owner }) => owner)].map(([owner, named]) => [owner, Object.fromEntries(named.map(({ name, field }) => [name, field]))]));
}

function claimOf(claim: ClaimFact, slots: Readonly<Record<string, string>> | undefined, isDefault: boolean): VocabularyClaim {
	const text = claimedText(claim);
	return {
		path: claim.vocab,
		...(text === undefined ? {} : { text }),
		...(claim.value === undefined ? {} : { value: claim.value }),
		...(claim.tokens.length === 0 ? {} : { tokens: claim.tokens }),
		...(slots === undefined ? {} : { slots }),
		...(isDefault ? { default: true as const } : {})
	};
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

export function stampClaims(nodeMap: NodeMap, { bindings: { claims, slots }, vocabulary }: { readonly bindings: Pick<BindingFacts, 'claims' | 'slots'>; readonly vocabulary: Pick<Vocabulary, 'kinds'> }): void {
	if (nodeMap.claimed === true) throw new Error('bindings: the model already has the claims of one run; a run with other bindings needs a model of its own');
	nodeMap.claimed = true;
	const named = slotsNamedIn(slots);
	const kindsAt = Map.groupBy(claims, ({ vocab }) => vocab);
	const isDefault = (claim: ClaimFact): boolean => isDefaultForm(vocabulary, claim) || kindsAt.get(claim.vocab)!.every(({ kind }) => kind === claim.kind);
	const own = Map.groupBy(claims.flatMap((claim) => (claim.kind === null ? [] : [{ kind: claim.kind, claim: claimOf(claim, named.get(claim.kind), isDefault(claim)) }])), ({ kind }) => kind);
	const inherited = ({ default: _, ...claim }: VocabularyClaim): VocabularyClaim => claim;
	const holders = heldBy(nodeMap);
	const claimsOf = (kind: string, entered: ReadonlySet<string> = new Set()): readonly VocabularyClaim[] => {
		const held = own.get(kind);
		if (held !== undefined) return held.map(({ claim }) => claim);
		const within = new Set([...entered, kind]);
		const folded = nodeMap.nodes.get(kind)?.foldedKinds ?? [];
		return [...(holders.get(kind) ?? []), ...folded.map((held) => held.kind)].flatMap((other) => (within.has(other) ? [] : claimsOf(other, within).map(inherited)));
	};
	for (const [kind, node] of nodeMap.nodes) {
		node.stampClaims(claimsOf(kind));
		if (takesNumber(node)) for (const slot of storageNodeOf(node).slots) slot.stampInNumber();
	}
}
