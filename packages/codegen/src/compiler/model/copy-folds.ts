import type { DisplayUnionMember, NodeMap } from '../types.ts';
import type { Multiplicity, Rule, RuleId } from '../../types/rule.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import { SYMBOL } from '../../types/rule-types.ts';
import {
	AbstractAssembledCompound,
	AssembledSupertype,
	concreteKindsOf,
	isNodeRef,
	isUnresolvedRef,
	storageKindOfValue,
	storageNodeOf,
	type AssembledNode,
	type AssembledNonterminal,
	type NodeRef,
	isNamelessCopy
} from './node-map.ts';

export interface SlotNarrowing {
	readonly slot: string;
	readonly kinds: readonly string[];
}

export interface FoldedCopy {
	readonly copy: string;
	readonly copyId: number;
	readonly source: string;
	readonly narrowing: readonly SlotNarrowing[];
}

export interface RefusedCopy {
	readonly copy: string;
	readonly source: string;
	readonly refused: string;
}

export type CopyFold = FoldedCopy | RefusedCopy;

export function isFoldedCopy(fold: CopyFold | undefined): fold is FoldedCopy {
	return fold !== undefined && 'narrowing' in fold;
}

interface ShownCopy {
	readonly copy: AssembledNode;
	readonly source: AssembledNode;
}

function compoundOf(node: AssembledNode): AbstractAssembledCompound | undefined {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AbstractAssembledCompound ? nodeStorage : undefined;
}

function* slotRefs(nodeMap: NodeMap): Generator<readonly [AssembledNonterminal, NodeRef<AssembledNode>]> {
	for (const node of nodeMap.nodes.values()) {
		for (const slot of compoundOf(node)?.slots ?? []) {
			for (const value of slot.values) {
				if (isNodeRef(value) && value.node !== undefined && !isUnresolvedRef(value.node)) yield [slot, value as NodeRef<AssembledNode>];
			}
		}
	}
}

function shownCopiesOf(nodeMap: NodeMap): Map<string, ShownCopy> {
	const shown = new Map<string, ShownCopy>();
	for (const [, ref] of slotRefs(nodeMap)) {
		const copy = ref.node as AssembledNode;
		if (ref.copyOf === undefined || copy.splitFrom !== ref.copyOf || copy.surfaceHidden || isNamelessCopy(copy)) continue;
		const source = nodeMap.nodes.get(ref.copyOf);
		if (source === undefined || ref.parseKindId !== source.kindId) continue;
		shown.set(copy.kind, { copy, source });
	}
	return shown;
}

function supertypeListing(kind: string, nodeMap: NodeMap): string | undefined {
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledSupertype && nodeStorage.subtypeNames.includes(kind)) return node.kind;
	}
	return undefined;
}

const layoutWalker = new RuleWalker<Rule<'normalize'>>();

function layoutOf(rule: Rule<'normalize'>): unknown {
	if (rule.fieldName !== undefined) return { slot: rule.fieldName, multiplicity: rule.multiplicity ?? 'one' };
	const children = layoutWalker.childrenOf(rule);
	return { [rule.type]: children.length > 0 ? children.map(layoutOf) : 'value' in rule ? rule.value : 'name' in rule ? rule.name : null };
}

function fieldedMultiplicities(rule: Rule<'normalize'>, into: Map<string, Multiplicity | undefined> = new Map()): Map<string, Multiplicity | undefined> {
	if (rule.fieldName !== undefined) into.set(rule.fieldName, rule.multiplicity);
	else for (const child of layoutWalker.childrenOf(rule)) fieldedMultiplicities(child, into);
	return into;
}

const MULTIPLICITY_WORDS: Readonly<Record<string, string>> = { optional: 'optional', array: 'a list', nonEmptyArray: 'a non-empty list' };

function multiplicityWord(multiplicity: Multiplicity | undefined): string {
	return multiplicity === undefined ? 'required' : (MULTIPLICITY_WORDS[multiplicity] ?? multiplicity);
}

function layoutDifference(copy: AbstractAssembledCompound, source: AbstractAssembledCompound): string | undefined {
	if (JSON.stringify(layoutOf(copy.renderRule)) === JSON.stringify(layoutOf(source.renderRule))) return undefined;
	const sourceMultiplicities = fieldedMultiplicities(source.renderRule);
	for (const [slot, multiplicity] of fieldedMultiplicities(copy.renderRule)) {
		const theirs = sourceMultiplicities.get(slot);
		if (sourceMultiplicities.has(slot) && theirs !== multiplicity) {
			return `${slot} is ${multiplicityWord(multiplicity)} where the source has it ${multiplicityWord(theirs)}`;
		}
	}
	return 'its fixed tokens are not the source fixed tokens';
}

export function stampCopyFolds(nodeMap: NodeMap): void {
	if (nodeMap.copyFolds !== undefined) return;
	const shown = shownCopiesOf(nodeMap);
	const decided = new Map<string, CopyFold>();
	const deciding = new Set<string>();
	const forced = new Map<string, string>();

	const admitted = (slot: AssembledNonterminal): { readonly kinds: ReadonlySet<string>; readonly nested?: string } => {
		const kinds = new Set<string>();
		let nested: string | undefined;
		for (const value of slot.values) {
			const stored = storageKindOfValue(value);
			if (stored === undefined) continue;
			const fold = shown.has(stored) ? decide(stored) : undefined;
			if (isFoldedCopy(fold) && fold.narrowing.length > 0) nested = stored;
			const kind = isFoldedCopy(fold) ? fold.source : stored;
			const concrete = nodeMap.nodes.has(kind) ? concreteKindsOf(kind, nodeMap) : [];
			for (const each of concrete.length === 0 ? [kind] : concrete) kinds.add(each);
		}
		return nested === undefined ? { kinds } : { kinds, nested };
	};

	const refusalOf = ({ copy, source }: ShownCopy): string | SlotNarrowing[] => {
		const ours = compoundOf(copy);
		const theirs = compoundOf(source);
		if (ours === undefined || theirs === undefined) return 'it is not a compound like its source';
		const listing = supertypeListing(copy.kind, nodeMap);
		if (listing !== undefined) return `the supertype ${listing} lists it`;
		const ourNames = ours.slots.map((slot) => slot.name);
		const theirNames = theirs.slots.map((slot) => slot.name);
		if (ourNames.join() !== theirNames.join()) return `its slots are not the source slots: it has ${ourNames.join(', ')} where the source has ${theirNames.join(', ')}`;
		const layout = layoutDifference(ours, theirs);
		if (layout !== undefined) return `its layout is not the source layout: ${layout}`;
		const narrowing: SlotNarrowing[] = [];
		for (const slot of ours.slots) {
			const sourceSlot = theirs.slots.find((each) => each.name === slot.name)!;
			if (slot.registeredOption !== undefined && sourceSlot.registeredOption === undefined) return `${slot.name} is an option where the source slot is not`;
			const own = admitted(slot);
			if (own.nested !== undefined) return `${slot.name} holds ${own.nested}, a copy that narrows its own source`;
			const whole = admitted(sourceSlot).kinds;
			const extra = [...own.kinds].filter((kind) => !whole.has(kind));
			if (extra.length > 0) return `${slot.name} admits ${extra.sort().join(', ')}, which the source slot does not`;
			if (own.kinds.size < whole.size) narrowing.push({ slot: slot.name, kinds: [...own.kinds].sort() });
		}
		return narrowing;
	};

	function decide(kind: string): CopyFold {
		const known = decided.get(kind);
		if (known !== undefined) return known;
		const copy = shown.get(kind)!;
		const fold: CopyFold = forced.has(kind)
			? { copy: kind, source: copy.source.kind, refused: forced.get(kind)! }
			: deciding.has(kind)
			? { copy: kind, source: copy.source.kind, refused: 'it holds itself' }
			: (() => {
					deciding.add(kind);
					const outcome = refusalOf(copy);
					deciding.delete(kind);
					return typeof outcome === 'string' ? { copy: kind, source: copy.source.kind, refused: outcome } : { copy: kind, copyId: copy.copy.kindId!, source: copy.source.kind, narrowing: outcome };
				})();
		decided.set(kind, fold);
		return fold;
	}

	const mergedNarrowing = (alternatives: readonly (readonly SlotNarrowing[])[], source: string): readonly SlotNarrowing[] | string => {
		if (alternatives.some((narrowing) => narrowing.length === 0)) return [];
		const [first] = alternatives as [readonly SlotNarrowing[]];
		const slotsOf = (narrowing: readonly SlotNarrowing[]): string => narrowing.map((each) => each.slot).join();
		if (alternatives.some((narrowing) => slotsOf(narrowing) !== slotsOf(first))) return `their narrowings name different slots of ${source}`;
		const differing = first.filter((each, at) => alternatives.some((narrowing) => narrowing[at]!.kinds.join() !== each.kinds.join()));
		if (differing.length > 1) return `their narrowings differ in more than one slot of ${source}`;
		const sourceSlots = compoundOf(nodeMap.nodes.get(source)!)!.slots;
		return first.flatMap((each, at) => {
			if (!differing.includes(each)) return [each];
			const kinds = [...new Set(alternatives.flatMap((narrowing) => narrowing[at]!.kinds))].sort();
			return kinds.length < admitted(sourceSlots.find((slot) => slot.name === each.slot)!).kinds.size ? [{ slot: each.slot, kinds }] : [];
		});
	};

	const slotFolds = (): { readonly folds: SlotFolds; readonly refused: ReadonlyMap<string, string> } => {
		const folds: SlotFolds = new Map();
		const refused = new Map<string, string>();
		const seen = new Set<AbstractAssembledCompound>();
		for (const node of nodeMap.nodes.values()) {
			const holder = compoundOf(node);
			if (holder === undefined || seen.has(holder)) continue;
			seen.add(holder);
			for (const slot of holder.slots) {
				const copies = new Map<string, FoldedCopy[]>();
				const present = new Set<string>();
				for (const value of slot.values) {
					const stored = storageKindOfValue(value);
					if (stored === undefined) continue;
					const fold = decided.get(stored);
					if (isFoldedCopy(fold)) copies.set(fold.source, [...(copies.get(fold.source) ?? []), fold]);
					else present.add(stored);
				}
				for (const [source, folded] of copies) {
					const merged = present.has(source) ? [] : mergedNarrowing(folded.map((fold) => fold.narrowing), source);
					if (typeof merged === 'string') for (const fold of folded) refused.set(fold.copy, `it shares ${holder.kind}.${slot.name} with another copy of ${source}, and ${merged}`);
					else (folds.get(slot) ?? folds.set(slot, new Map()).get(slot)!).set(source, merged);
				}
			}
		}
		return { folds, refused };
	};

	for (;;) {
		decided.clear();
		for (const kind of shown.keys()) decide(kind);
		const { folds, refused } = slotFolds();
		const fresh = [...refused].filter(([kind]) => !forced.has(kind));
		if (fresh.length === 0) {
			nodeMap.copyFolds = decided;
			foldInto(nodeMap, shown, decided, folds);
			return;
		}
		for (const [kind, reason] of fresh) forced.set(kind, reason);
	}
}

type SlotFolds = Map<AssembledNonterminal, Map<string, readonly SlotNarrowing[]>>;

function foldInto(nodeMap: NodeMap, shown: ReadonlyMap<string, ShownCopy>, decided: ReadonlyMap<string, CopyFold>, folds: SlotFolds): void {
	const sources = new Map<string, AssembledNode>();
	for (const fold of decided.values()) if (isFoldedCopy(fold)) sources.set(fold.copy, shown.get(fold.copy)!.source);
	if (sources.size === 0) return;
	foldSlotRefs(nodeMap, sources, folds);
	foldRuleSymbols(nodeMap, sources);
	foldDisplayUnions(nodeMap, sources);
	for (const copy of sources.keys()) removeKind(nodeMap, copy);
}

function foldSlotRefs(nodeMap: NodeMap, sources: ReadonlyMap<string, AssembledNode>, folds: SlotFolds): void {
	const refs = [...slotRefs(nodeMap)];
	for (const [slot, ref] of refs) {
		const source = sources.get(ref.node!.kind);
		if (source === undefined) continue;
		const narrowing = folds.get(slot)!.get(source.kind)!;
		const values = slot.values as NodeRef[];
		if (values.some((value) => value !== ref && storageKindOfValue(value) === source.kind)) values.splice(values.indexOf(ref), 1);
		else {
			const folded = ref as { node?: AssembledNode; storageKindId?: number; copyOf?: string; narrowing?: readonly SlotNarrowing[]; storage?: unknown };
			folded.node = source;
			folded.storageKindId = source.kindId;
			delete folded.copyOf;
			delete folded.storage;
			if (narrowing.length > 0) folded.narrowing = narrowing;
		}
		slot.storageInfo = undefined;
	}
}

const symbolWalker = new RuleWalker<Rule<'normalize'>>();

function foldRuleSymbols(nodeMap: NodeMap, sources: ReadonlyMap<string, AssembledNode>): void {
	const seen = new Set<object>();
	const visit = (rule: Rule<'normalize'>): void => {
		if (seen.has(rule)) return;
		seen.add(rule);
		const source = rule.type === SYMBOL ? sources.get(rule.name) : undefined;
		if (source !== undefined) {
			const symbol = rule as { name: string; kindId?: number; copyOf?: string; aliasedTo?: string; aliasedToId?: number };
			symbol.name = source.kind;
			symbol.kindId = source.kindId;
			delete symbol.copyOf;
			delete symbol.aliasedTo;
			delete symbol.aliasedToId;
		}
		for (const child of symbolWalker.childrenOf(rule)) visit(child);
	};
	for (const rule of Object.values(nodeMap.normalizedRules ?? {})) visit(rule);
	for (const node of nodeMap.nodes.values()) {
		const compound = compoundOf(node);
		if (compound !== undefined) {
			visit(compound.renderRule);
			visit(compound.simplifiedRule);
		}
	}
}

function foldDisplayUnions(nodeMap: NodeMap, sources: ReadonlyMap<string, AssembledNode>): void {
	const unions = nodeMap.displayUnions as Map<string, readonly DisplayUnionMember[]> | undefined;
	for (const [display, members] of unions ?? []) {
		const kept = members.filter((member) => member.literal || !sources.has(member.storage));
		if (kept.length === members.length) continue;
		if (kept.every((member) => !member.literal && member.storage === display)) unions!.delete(display);
		else unions!.set(display, kept);
	}
}

function removeKind(nodeMap: NodeMap, kind: string): void {
	const node = nodeMap.nodes.get(kind)!;
	nodeMap.nodes.delete(kind);
	if (nodeMap.normalizedRules !== undefined) delete nodeMap.normalizedRules[kind];
	(nodeMap.slotByRuleId as Map<string, unknown>).delete(kind);
	const byRule = nodeMap.nodeByRuleId as Map<RuleId, AssembledNode>;
	for (const [id, owner] of byRule) if (owner === node) byRule.delete(id);
	const byKindId = nodeMap.nodeByKindId as Map<number, AssembledNode>;
	if (node.kindId !== undefined && byKindId.get(node.kindId) === node) byKindId.delete(node.kindId);
}

export function copyFoldDiagnostics(nodeMap: NodeMap, grammar: string): GrammarDiagnostic[] {
	return [...(nodeMap.copyFolds?.values() ?? [])].flatMap((fold) =>
		isFoldedCopy(fold)
			? []
			: [
					{
						scope: 'grammar',
						grammar,
						code: 'shown-copy-not-narrowing',
						severity: 'warning',
						canProceed: true,
						ownerKind: fold.copy,
						message: `${fold.copy} is shown as ${fold.source} but does not narrow it: ${fold.refused}; give it a visible name of its own with alias(copy(…), $.<name>)`,
						details: { copy: fold.copy, source: fold.source }
					} satisfies GrammarDiagnostic
				]
	);
}
