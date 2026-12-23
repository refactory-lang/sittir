import { foldDisplays, type KindDisplay } from './fold-displays.ts';
import { emitShapeFailure, emitShapeFailures, type EmitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import { SUPERTYPE } from '@sittir/model/rule-types'; // @rule-type-consts
import type { AnyRule, SimplifiedRule } from '@sittir/model/rule';
import { type GeneratedKindEntry } from '../dsl/symbol-table.ts';
import { findEntryForKindName } from '@sittir/model/symbol-table';
import type { DisplayUnions } from '@sittir/model/node-model-members';
import { withOwnAnnotations } from '../dsl/annotations.ts';
import { absorbAlignedIds, reownRuleIds, withKindFacts } from '../dsl/rule-attrs.ts';
import { asSourceHolds, foldDifference, leadsDiffer, mergeDifference, slotKindsInLayout, slotText, type MergeShape } from './merge-shape.ts';
import { AbstractAssembledCompound, AssembledSupertype, aliasContentRefs, concreteKindsOf, foldedKindOf, isAliasEnvelopeKind, isFixedTextLeaf, isMergeDisplay, isMultiple, isNamelessCopy, isNodeRef, isRequired, isUnresolvedRef, slotMinimum, storageKindOfRef, storageKindOfValue, storageNodeOf, withoutMinimum, type AssembledNode, type AssembledNonterminal, type NodeBackedRef, type NodeOrTerminal, type NodesCtx, type StorageNode, type SubtypeRef } from './model/node-map.ts';
import { type UnresolvedRef } from '@sittir/model/node-model-members';

export interface AliasStorage {
	readonly name: string;
	readonly literal?: string;
	readonly kindId?: number;
}

export function aliasEnvelopeStorages(
	rules: Readonly<Record<string, SimplifiedRule>>,
	kindEntries: readonly GeneratedKindEntry[],
	word: string | null,
	folds: ReadonlyMap<string, readonly string[]> = new Map(),
	displayUnions: DisplayUnions = new Map()
): ReadonlyMap<string, AliasStorage> {
	const undeclared = [...foldDisplays(kindDisplaysOf(displayUnions, kindEntries))].filter(([display]) => !folds.has(display));
	if (undeclared.length > 0) throw emitShapeFailures(undeclared.map(([display, storages]) => storageCountFailure(display, storages)));
	const storages = new Map<string, AliasStorage>();
	for (const display of Object.keys(rules)) {
		if (!isAliasEnvelopeKind(display, { simplifiedRules: rules, kindEntries, folds })) continue;
		const refs = aliasContentRefs(rules[display]) as readonly AliasStorage[];
		if (refs.some((ref) => ref.name === word)) continue;
		if (refs.length !== 1)
			throw emitShapeFailure(storageCountFailure(display, refs.map((ref) => ref.name)));
		const storage = refs[0]!;
		if (rules[storage.name]?.type === SUPERTYPE) continue;
		storages.set(display, storage);
	}
	return storages;
}

function kindDisplaysOf(displayUnions: DisplayUnions, kindEntries: readonly GeneratedKindEntry[]): readonly KindDisplay[] {
	return [...displayUnions].flatMap(([display, members]) =>
		members.map((member) => ({ display, storage: member.storage, terminal: member.literal || findEntryForKindName(kindEntries, member.storage)?.terminal === true }))
	);
}

function storageCountFailure(display: string, storages: readonly string[]): EmitShapeFailure {
	return {
		code: 'alias-envelope-storage-count',
		ownerKind: display,
		message: `alias envelope '${display}' has ${storages.length} storages (${storages.join(', ')}); an alias envelope has one storage`,
		proposal: `declare the fold: merge(${JSON.stringify(display)}, ${JSON.stringify(storages)})`,
		details: { display, storages }
	};
}

export function foldStorages(rules: Readonly<Record<string, SimplifiedRule>>, folds: ReadonlyMap<string, readonly string[]> = new Map()): ReadonlyMap<string, readonly string[]> {
	return new Map(
		[...folds.keys()].flatMap((display) => {
			const refs = aliasContentRefs(rules[display]);
			return refs === undefined ? [] : [[display, refs.map((ref) => ref.name)] as const];
		})
	);
}

export function copyFoldBodies<R extends AnyRule>(rules: Record<string, R>, folds: ReadonlyMap<string, readonly string[]>): void {
	for (const [display, kinds] of folds) {
		const { annotations: _annotations, inlinedFrom: _inlinedFrom, ...body } = rules[kinds[0]!]!;
		const copy = withKindFacts(absorbAlignedIds(reownRuleIds(body as R, display), ...kinds.map((kind) => rules[kind]!)), rules[display]!);
		rules[display] = withOwnAnnotations(copy, { fold: kinds });
	}
}

export function withAliasEnvelopeEntries<V>(table: ReadonlyMap<string, V> | undefined, storages: ReadonlyMap<string, AliasStorage>): ReadonlyMap<string, V> | undefined {
	if (table === undefined) return undefined;
	const entries = [...storages].flatMap(([display, storage]) => (table.has(storage.name) ? [[display, table.get(storage.name)!] as const] : []));
	return entries.length === 0 ? table : new Map([...table, ...entries]);
}

export function linkFolds(nodes: ReadonlyMap<string, AssembledNode>, folds: ReadonlyMap<string, readonly string[]>, idFolds: ReadonlyMap<number, readonly number[]> = new Map()): void {
	for (const [kind, fold] of folds) {
		const node = nodes.get(kind);
		if (node !== undefined && node.modelType !== 'alias') linkFold(node, fold, nodes, idFolds);
	}
	pointRefsAtFolds(nodes, new Map([...linkCopyFolds(nodes), ...linkExternalFolds(nodes, idFolds)]));
	const ctx: NodesCtx = { nodes };
	const refused = [...nodes.values()].flatMap((display) => {
		if (!isMergeDisplay(display)) return [];
		const kinds = display.foldedKinds;
		const difference = heldFoldDifference(kinds, ctx);
		return difference === undefined ? [] : [mergeRefusal({ display, kinds: kinds.map((kind) => kind.kind), reason: difference })];
	});
	if (refused.length > 0) throw emitShapeFailures(refused);
}

export interface DroppedSubtype {
	readonly held: SubtypeRef;
	readonly dropped: SubtypeRef;
}

export function refuseDroppedFoldKinds(nodes: ReadonlyMap<string, AssembledNode>, droppedBy: ReadonlyMap<string, readonly DroppedSubtype[]>): void {
	const ctx: NodesCtx = { nodes };
	const kindOf = ({ name, storageKindId }: SubtypeRef): AssembledNode | undefined => foldedKindOf({ node: { kind: 'unresolved-ref', name }, storageKindId, multiplicity: 'single' }, ctx);
	const refused = [...droppedBy].flatMap(([supertype, subtypes]) =>
		subtypes.flatMap(({ held, dropped }): EmitShapeFailure[] => {
			const [first, other] = [kindOf(held), kindOf(dropped)];
			const difference = first === undefined || other === undefined ? undefined : admittedDifference(first, other, ctx);
			if (difference === undefined) return [];
			return [
				{
					code: 'supertype-fold-kind-dropped',
					ownerKind: supertype,
					message: `supertype '${supertype}' shows '${first!.kind}' and '${other!.kind}' as '${held.name}' and holds only '${first!.kind}', but ${difference}`,
					proposal: `give '${other!.kind}' a visible name of its own, or show it outside '${supertype}'`,
					details: { supertype, fold: held.name, held: first!.kind, dropped: other!.kind }
				}
			];
		})
	);
	if (refused.length > 0) throw emitShapeFailures(refused);
}

function admittedDifference(first: AssembledNode, other: AssembledNode, ctx: NodesCtx): string | undefined {
	const admits = (slot: AssembledNonterminal): string =>
		`${slotText({ name: slot.name, required: isRequired(slot), multiple: isMultiple(slot) })} admits ${[...new Set(heldKindsOf(slot, ctx))].sort().join(', ')}`;
	for (const slot of storageNodeOf(first).slots) {
		const [ours, theirs] = [admits(slot), admits(storageNodeOf(other).slots.find(({ name }) => name === slot.name)!)];
		if (ours !== theirs) return `${ours} in '${first.kind}' and ${theirs} in '${other.kind}'`;
	}
	return undefined;
}

function heldFoldKinds(slot: AssembledNonterminal | undefined, ctx: NodesCtx): ReadonlyMap<string, string> {
	const held = new Map<string, Set<string>>();
	for (const value of slot?.values ?? []) {
		if (!isNodeRef(value)) continue;
		const kind = foldedKindOf(value, ctx);
		if (kind === undefined) continue;
		const fold = isUnresolvedRef(value.node) ? value.node.name : value.node.kind;
		held.set(fold, (held.get(fold) ?? new Set<string>()).add(kind.kind));
	}
	return new Map([...held].map(([fold, kinds]) => [fold, [...kinds].sort().join(', ')]));
}

function heldFoldDifference(kinds: readonly AssembledNode[], ctx: NodesCtx): string | undefined {
	for (const name of new Set(kinds.flatMap((kind) => storageNodeOf(kind).slots.map((slot) => slot.name)))) {
		const held = kinds.map((kind) => [kind, heldFoldKinds(storageNodeOf(kind).slots.find((slot) => slot.name === name), ctx)] as const);
		for (const fold of new Set(held.flatMap(([, folds]) => [...folds.keys()]))) {
			const holding = held.flatMap(([kind, folds]) => (folds.has(fold) ? [[kind, folds.get(fold)!] as const] : []));
			const [first, other] = [holding[0]!, holding.find(([, members]) => members !== holding[0]![1])];
			if (other !== undefined) return `${first[0].kind} holds ${first[1]} of ${fold} in ${name} and ${other[0].kind} holds ${other[1]}, which the run-time check cannot tell apart: it places a node of ${fold} by its kind id alone`;
		}
	}
	return undefined;
}

function mergeRefusal({ display, kinds, reason }: { readonly display: AssembledNode; readonly kinds: readonly string[]; readonly reason: string }): EmitShapeFailure {
	return { code: 'merge-shape-differs', ownerKind: display.kind, message: `merge '${display.kind}': ${reason}`, details: { merge: display.kind, kinds } };
}

function copyRefusal({ copy, source, reason }: { readonly copy: AssembledNode; readonly source: AssembledNode; readonly reason: string }): EmitShapeFailure {
	return {
		code: 'shown-copy-not-narrowing',
		ownerKind: copy.kind,
		message: `${copy.kind} is shown as ${source.kind} but does not narrow it: ${reason}; give it a visible name of its own with alias(copy(…), $.<name>)`,
		details: { copy: copy.kind, source: source.kind }
	};
}

export function shapeOf(node: StorageNode | AbstractAssembledCompound, ctx: NodesCtx): MergeShape {
	return {
		kind: node.kind,
		slots: node.slots.map((slot) => ({ name: slot.name, required: isRequired(slot), multiple: isMultiple(slot), minimum: slotMinimum(slot) })),
		...(node instanceof AbstractAssembledCompound
			? { template: node.templateLayout, slotKinds: slotKindsInLayout(node.templateLayout, (name) => heldKindsOf(node.slots.find((slot) => slot.name === name), ctx)) }
			: {})
	};
}

function heldKindsOf(slot: AssembledNonterminal | undefined, ctx: NodesCtx): readonly string[] {
	return (slot?.values ?? []).flatMap((value) => {
		if ('value' in value && typeof value.value === 'string') return [JSON.stringify(value.value)];
		const kind = storageKindOfValue(value, ctx);
		if (kind === undefined) return [];
		const concrete = ctx.nodes.has(kind) ? concreteKindsOf(kind, ctx) : [];
		return concrete.length === 0 ? [kind] : concrete;
	});
}

function chosenKindsOf(layout: unknown): readonly unknown[] {
	const { CHOICE: arms, ...rest } = layout as { readonly CHOICE?: readonly unknown[] };
	return arms === undefined || Object.keys(rest).length > 0 ? [layout] : arms.flatMap(chosenKindsOf);
}

function choosesContentArms(node: StorageNode): boolean {
	if (!(node instanceof AbstractAssembledCompound) || node.slots.length !== 1) return false;
	const values = node.slots[0]!.values;
	return values.every(isNodeRef) && JSON.stringify(chosenKindsOf(node.templateLayout)) === JSON.stringify(values.map((value) => ({ SYMBOL: storageKindOfRef(value.node) })));
}

interface ShownCopy {
	readonly copy: StorageNode;
	readonly source: StorageNode;
}

type CopyDecision = { readonly folds: true } | { readonly refused: string };

const FOLDS: CopyDecision = { folds: true };

function* slotRefsOf(nodes: ReadonlyMap<string, AssembledNode>): Generator<NodeBackedRef> {
	for (const node of nodes.values()) {
		if (node.modelType === 'alias') continue;
		const held = [...node.slots.map((slot) => slot.values), ...(node instanceof AssembledSupertype ? [node.subtypes] : [])];
		for (const values of held) for (const value of values) if (isNodeRef(value)) yield value;
	}
}

function shownCopiesOf(nodes: ReadonlyMap<string, AssembledNode>): ReadonlyMap<string, ShownCopy> {
	const shown = new Map<string, ShownCopy>();
	for (const ref of slotRefsOf(nodes)) {
		if (ref.copyOf === undefined) continue;
		const [copy, source] = [nodes.get(storageKindOfRef(ref.node)), nodes.get(ref.copyOf)];
		if (copy === undefined || source === undefined || copy.modelType === 'alias' || source.modelType === 'alias') continue;
		if (copy.splitFrom !== ref.copyOf || copy.surfaceHidden || isNamelessCopy(copy) || ref.parseKindId !== source.kindId) continue;
		shown.set(copy.kind, { copy, source });
	}
	for (const node of nodes.values()) {
		if (node.modelType === 'alias') continue;
		for (const slot of node.slots) {
			const copy = slot.inlinedFrom === undefined ? undefined : nodes.get(slot.inlinedFrom);
			const source = copy?.splitFrom === undefined ? undefined : nodes.get(copy.splitFrom);
			if (copy === undefined || source === undefined || copy.modelType !== 'envelope' || source.modelType !== 'envelope') continue;
			shown.set(copy.kind, { copy, source });
		}
	}
	return shown;
}

function compoundOf(node: StorageNode): AbstractAssembledCompound | undefined {
	return node instanceof AbstractAssembledCompound ? node : undefined;
}

function decideCopyFolds(nodes: ReadonlyMap<string, AssembledNode>, shown: ReadonlyMap<string, ShownCopy>): ReadonlyMap<string, CopyDecision> {
	const decisions = new Map<string, CopyDecision>();
	const deciding = new Set<string>();
	const ctx: NodesCtx = { nodes };
	const admitted = (slot: AssembledNonterminal): ReadonlyMap<string, ReadonlySet<string>> => {
		const kinds = new Map<string, Set<string>>();
		for (const value of slot.values) {
			const stored = storageKindOfValue(value, ctx);
			if (stored === undefined) continue;
			const kind = shown.has(stored) && !('refused' in decide(stored)) ? shown.get(stored)!.source.kind : stored;
			const concrete = nodes.has(kind) ? concreteKindsOf(kind, { nodes }) : [];
			for (const each of concrete.length === 0 ? [kind] : concrete) (kinds.get(each) ?? kinds.set(each, new Set()).get(each)!).add(kind === stored ? each : stored);
		}
		return kinds;
	};
	const decisionOf = ({ copy, source }: ShownCopy): CopyDecision => {
		const [ours, theirs] = [compoundOf(copy), compoundOf(source)];
		if (ours === undefined || theirs === undefined) return { refused: 'it is not a compound like its source' };
		const armsCompared = choosesContentArms(copy) && choosesContentArms(source);
		const shape = (node: StorageNode): MergeShape => (armsCompared ? { kind: node.kind, slots: shapeOf(node, ctx).slots } : shapeOf(node, ctx));
		const narrowed = asSourceHolds({ source: shape(source), copy: shape(copy) });
		const difference = mergeDifference(shape(source), narrowed);
		if (difference !== undefined) return { refused: `its shape is not the source shape: ${difference}` };
		if (leadsDiffer(shape(source), narrowed)) return { refused: 'it and its source differ in whether a list leads with its separator, and a copy is written by its source template' };
		for (const slot of ours.slots) {
			const whole = admitted(theirs.slots.find((each) => each.name === slot.name)!);
			const own = admitted(slot);
			const extra = [...own.keys()].filter((kind) => !whole.has(kind));
			if (extra.length > 0) return { refused: `${slot.name} admits ${extra.sort().join(', ')}, which the source slot does not` };
			const widened = [...own].find(([kind, held]) => held.has(kind) && !whole.get(kind)!.has(kind));
			if (widened !== undefined) return { refused: `${slot.name} holds any ${widened[0]}, where the source slot holds only ${[...whole.get(widened[0])!].sort().join(', ')}` };
		}
		return FOLDS;
	};
	function decide(kind: string): CopyDecision {
		const known = decisions.get(kind);
		if (known !== undefined) return known;
		if (deciding.has(kind)) return { refused: 'it holds itself' };
		deciding.add(kind);
		const decision = decisionOf(shown.get(kind)!);
		deciding.delete(kind);
		decisions.set(kind, decision);
		return decision;
	}
	for (const kind of shown.keys()) decide(kind);
	return decisions;
}

function linkCopyFolds(nodes: ReadonlyMap<string, AssembledNode>): ReadonlyMap<string, StorageNode> {
	const shown = shownCopiesOf(nodes);
	const decisions = decideCopyFolds(nodes, shown);
	const refused = [...decisions].flatMap(([kind, decision]) => ('refused' in decision ? [[shown.get(kind)!, decision.refused] as const] : []));
	if (refused.length > 0) throw emitShapeFailures(refused.map(([{ copy, source }, reason]) => copyRefusal({ copy, source, reason })));
	for (const { copy, source } of shown.values()) foldKind(copy, source);
	return new Map([...shown].map(([kind, { source }]) => [kind, source]));
}

function linkExternalFolds(nodes: ReadonlyMap<string, AssembledNode>, idFolds: ReadonlyMap<number, readonly number[]>): ReadonlyMap<string, StorageNode> {
	const externals = new Map(
		[...nodes.values()].flatMap((node) =>
			node.modelType !== 'alias' && node.kindId !== undefined && node.kindEntry?.visibleExternal === true && isFixedTextLeaf(node) ? [[node.kindId, node] as const] : []
		)
	);
	const sources = new Map<string, StorageNode>();
	for (const [shown, tokens] of idFolds) {
		const source = externals.get(shown);
		if (source === undefined) continue;
		for (const id of tokens) {
			const token = externals.get(id);
			if (token === undefined || token === source || token.text !== source.text) continue;
			foldKind(token, source);
			sources.set(token.kind, source);
		}
	}
	return sources;
}

function foldKind(kind: StorageNode, source: StorageNode): void {
	kind.foldedInto = source;
	kind.userFacing = false;
	kind.irKey = undefined;
	source.foldedKinds = [...(source.foldedKinds ?? [source]), kind];
}

function pointRefsAtFolds(nodes: ReadonlyMap<string, AssembledNode>, sources: ReadonlyMap<string, StorageNode>): void {
	for (const ref of slotRefsOf(nodes)) {
		const source = sources.get(storageKindOfRef(ref.node));
		if (source === undefined) continue;
		const held = ref as { node: AssembledNode | UnresolvedRef; copyOf?: string };
		held.node = isUnresolvedRef(ref.node) ? { kind: 'unresolved-ref', name: source.kind } : source;
		delete held.copyOf;
		delete ref.storage;
	}
}

function linkFold(display: StorageNode, fold: readonly string[], nodes: ReadonlyMap<string, AssembledNode>, idFolds: ReadonlyMap<number, readonly number[]>): void {
	const kinds = fold.flatMap((kind) => {
		const node = nodes.get(kind);
		return node === undefined || node.modelType === 'alias' ? [] : [node];
	});
	const missing = fold.find((kind) => !kinds.some((node) => node.kind === kind));
	if (missing !== undefined)
		throw emitShapeFailure({
			code: 'merge-kind-missing',
			ownerKind: display.kind,
			message: `merge '${display.kind}': '${missing}' is no rule of the grammar`,
			details: { merge: display.kind, kind: missing }
		});
	const leaf = kinds.find((member) => compoundOf(member) === undefined);
	if (leaf !== undefined) throw emitShapeFailure(mergeRefusal({ display, kinds: fold, reason: `'${leaf.kind}' is no compound, so it has no template to compare` }));
	const first = kinds.find((kind) => kind.kindId !== undefined && kinds.every((other) => other === kind || idFolds.get(kind.kindId!)?.includes(other.kindId!) === true));
	if (first === undefined)
		throw emitShapeFailure({
			code: 'merge-kinds-not-one-symbol',
			ownerKind: display.kind,
			message: `merge '${display.kind}': the parser shows ${fold.join(', ')} as more than one symbol`,
			details: { merge: display.kind, kinds: fold }
		});
	const difference = foldDifference([first, ...kinds.filter((kind) => kind !== first)].map((kind) => shapeOf(kind, { nodes })));
	if (difference !== undefined) throw emitShapeFailure(mergeRefusal({ display, kinds: fold, reason: difference }));
	for (const member of kinds) {
		member.foldedInto = display;
		member.userFacing = false;
	}
	const heldOf = (slot: AssembledNonterminal): readonly AssembledNonterminal[] => kinds.flatMap((member) => member.slots.filter((held) => held.name === slot.name));
	display.foldedKinds = kinds;
	(display as { kindEntry?: unknown }).kindEntry ??= first.kindEntry;
	(display as unknown as { _slots: readonly AssembledNonterminal[] })._slots = Object.freeze(display.slots.map((slot) => withHeldSlots(slot, heldOf(slot))));
}

function leadsOneItem(held: readonly AssembledNonterminal[]): boolean {
	const leading = new Set(held.map(({ leadingDelimiter }) => leadingDelimiter));
	return leading.size === 2 && leading.has('mandatory') && leading.has('none');
}

function valueKey(value: NodeOrTerminal): string {
	if ('value' in value && typeof value.value === 'string') return `t:${value.value}`;
	const { node, storageKindId } = value as { readonly node?: AssembledNode | UnresolvedRef; readonly storageKindId?: number };
	return node === undefined ? '?' : `${isUnresolvedRef(node) ? `u:${node.name}` : `n:${node.kind}`}#${storageKindId ?? ''}`;
}

function withHeldSlots(slot: AssembledNonterminal, held: readonly AssembledNonterminal[]): AssembledNonterminal {
	const values = heldUnion(slot.values, held.flatMap(({ values }) => values));
	const everyKindNeedsTwo = held.every((each) => slotMinimum(each) === 2);
	return Object.assign(Object.create(Object.getPrototypeOf(slot)) as AssembledNonterminal, slot, {
		values: everyKindNeedsTwo ? values : withoutMinimum(values),
		...(leadsOneItem(held) ? { leadingDelimiter: 'none', singleElementNeedsLeading: true } : {})
	});
}

function heldUnion(own: readonly NodeOrTerminal[], held: readonly NodeOrTerminal[]): readonly NodeOrTerminal[] {
	const seen = new Set<string>();
	return [...own, ...held].filter((value) => {
		const key = valueKey(value);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
