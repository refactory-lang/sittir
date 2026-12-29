import { foldDisplays, type KindDisplay } from './fold-displays.ts';
import { emitShapeFailure, emitShapeFailures, type EmitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import { CHOICE, SEQ, SUPERTYPE, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { isRepeatedMultiplicity } from '@sittir/model/multiplicity';
import type { RenderRule, Rule, SimplifiedRule, SymbolRule } from '@sittir/model/rule';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { type GeneratedKindEntry } from '../dsl/symbol-table.ts';
import { findEntryForKindName } from '@sittir/model/symbol-table';
import type { DisplayUnions } from '@sittir/model/node-model-members';
import { withOwnAnnotations } from '../dsl/annotations.ts';
import { absorbAlignedIds, reownRuleIds, withKindFacts } from '../dsl/rule-attrs.ts';
import { runToFixpoint } from './fixpoint.ts';
import { wideningOf, withoutLeftOut, type KindOf, type NarrowingCtx } from './copy-narrowing.ts';
import { asSourceHolds, copyDifference, foldDifference, heldFoldDifference, heldFoldShape, isSlotLayout, layoutOf, slotKindsInLayout, slotText, type HeldFoldShape, type MergeShape } from './merge-shape.ts';
import { AbstractAssembledCompound, AssembledSupertype, aliasContentRefs, concreteKindsOf, foldedKindOf, isAliasEnvelopeKind, isFixedTextLeaf, isMergeDisplay, isMultiple, isNamelessCopy, isNodeRef, isRequired, isTerminalValue, isUnresolvedRef, nodeOfRef, slotMaximum, slotMinimum, storageKindOfRef, storageKindOfValue, storageNodeOf, surfaceNodeOf, withoutMinimum, type AssembledNode, type AssembledNonterminal, type DeriveCtx, type NodeBackedRef, type NodeOrTerminal, type NodesCtx, type StorageNode, type SubtypeRef } from './model/node-map.ts';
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

export function copyFoldBodies(rules: Record<string, RenderRule>, folds: ReadonlyMap<string, readonly string[]>): void {
	for (const [display, kinds] of folds) {
		const { annotations: _annotations, inlinedFrom: _inlinedFrom, ...body } = rules[kinds[0]!]!;
		const bodies = kinds.map((kind) => rules[kind]!);
		const copy = withKindFacts(withOptionalLead(absorbAlignedIds(reownRuleIds(body as RenderRule, display), ...bodies), bodies), rules[display]!);
		rules[display] = withOwnAnnotations(copy, { fold: kinds });
	}
}

function withOptionalLead(copy: RenderRule, bodies: readonly RenderRule[]): RenderRule {
	const leads = new Set(bodies.map(({ separator }) => separator?.leading));
	if (copy.separator === undefined || leads.size !== 2 || !leads.has('mandatory') || !leads.has(undefined)) return copy;
	return { ...copy, separator: { ...copy.separator, leading: 'optional', singleElementNeedsLeading: true } };
}

const refWalker = new RuleWalker<Rule>();

function sourcesOfShownCopies(rules: Readonly<Record<string, Rule>>, folds: ReadonlyMap<string, readonly string[]>): ReadonlyMap<string, string> {
	const refs = Object.values(rules).flatMap((rule) =>
		refWalker.fold<SymbolRule[]>(rule, [], (found, each) => (each.type === SYMBOL ? [...found, each] : each.type === SUPERTYPE ? [...found, ...each.subtypes] : found))
	);
	return new Map(refs.flatMap(({ name, aliasedTo, copyOf }) => (copyOf !== undefined && aliasedTo !== undefined && (aliasedTo === copyOf || folds.get(aliasedTo)?.includes(copyOf)) ? [[name, copyOf] as const] : [])));
}

function mostOfField(rule: Rule, fieldName: string): number {
	if (rule.fieldName !== undefined) return rule.fieldName === fieldName ? 1 : 0;
	const counts = rule.type === SEQ || rule.type === CHOICE ? rule.members.map((member) => mostOfField(member, fieldName)) : [];
	return rule.type === CHOICE ? Math.max(0, ...counts) : counts.reduce((sum, count) => sum + count, 0);
}

interface CopiedListCtx {
	readonly owner: string;
	readonly body: Rule;
}

function listWrittenBy(rule: Rule): Rule | undefined {
	if (isRepeatedMultiplicity(rule.multiplicity)) return rule;
	return rule.type === CHOICE && isSlotLayout(layoutOf(rule)) ? rule.members.find((arm) => isRepeatedMultiplicity(arm.multiplicity)) : undefined;
}

function asListOfOne(copy: Rule, source: Rule, ctx: CopiedListCtx): Rule {
	const list = listWrittenBy(source);
	if (list !== undefined) {
		const { fieldName } = copy;
		if (isRepeatedMultiplicity(copy.multiplicity) || copy.type === SEQ || fieldName !== list.fieldName) return copy;
		if (fieldName !== undefined && mostOfField(ctx.body, fieldName) > 1) return copy;
		return {
			...copy,
			multiplicity: copy.multiplicity === 'optional' ? 'array' : 'nonEmptyArray',
			maximum: 1,
			...(list.separator === undefined ? {} : { separator: { value: reownRuleIds(list.separator.value, ctx.owner) } })
		};
	}
	if (copy.type !== source.type || (copy.type !== SEQ && copy.type !== CHOICE)) return copy;
	const members = (source as typeof copy).members;
	return members.length !== copy.members.length ? copy : { ...copy, members: copy.members.map((member, at) => asListOfOne(member, members[at]!, ctx)) };
}

export function holdListsOfShownCopies(rules: Record<string, RenderRule>, folds: ReadonlyMap<string, readonly string[]> = new Map()): void {
	for (const [copy, source] of sourcesOfShownCopies(rules, folds)) {
		if (rules[copy] !== undefined && rules[source] !== undefined) rules[copy] = asListOfOne(rules[copy], rules[source], { owner: copy, body: rules[copy] });
	}
}

export function withAliasEnvelopeEntries<V>(table: ReadonlyMap<string, V> | undefined, storages: ReadonlyMap<string, AliasStorage>): ReadonlyMap<string, V> | undefined {
	if (table === undefined) return undefined;
	const entries = [...storages].flatMap(([display, storage]) => (table.has(storage.name) ? [[display, table.get(storage.name)!] as const] : []));
	return entries.length === 0 ? table : new Map([...table, ...entries]);
}

export interface FoldInput extends NodesCtx {
	readonly rules: NormalizedRules;
	readonly derive: DeriveCtx;
	readonly folds: ReadonlyMap<string, readonly string[]>;
	readonly idFolds?: ReadonlyMap<number, readonly number[]>;
	readonly foldPlaces?: ReadonlyMap<string, string>;
}

export function linkFolds(input: FoldInput): void {
	const { nodes, folds, idFolds = new Map(), foldPlaces = new Map() } = input;
	for (const [kind, fold] of folds) {
		const node = nodes.get(kind);
		if (node !== undefined && node.modelType !== 'alias') linkFold(node, fold, nodes, idFolds, foldPlaces);
	}
	linkCopyFolds(input);
	linkExternalFolds(nodes, idFolds);
	const ctx: NodesCtx = { nodes };
	const refused = [...nodes.values()].flatMap((display) => {
		if (!isMergeDisplay(display)) return [];
		const kinds = display.foldedKinds;
		const difference = heldFoldDifference(kinds.map((kind) => heldFoldsOf(kind, ctx)));
		return difference === undefined ? [] : [mergeRefusal({ display, kinds: kinds.map((kind) => kind.kind), reason: difference })];
	});
	if (refused.length > 0) throw emitShapeFailures(refused);
	for (const node of nodes.values()) if (node.foldedKinds !== undefined) stampFoldedSlots(node, node.foldedKinds, ctx);
}

function stampFoldedSlots(display: AssembledNode, kinds: readonly AssembledNode[], ctx: NodesCtx): void {
	const reached = kinds.map((kind) => foldKindsUnder(kind, ctx));
	for (const slot of storageNodeOf(display).slots) {
		slot.foldedSlots = reached.map((members) => members.flatMap((member) => storageNodeOf(member).slots.filter((held) => held.name === slot.name)));
	}
}

function foldKindsUnder(kind: AssembledNode, ctx: NodesCtx): readonly AssembledNode[] {
	const reached = new Set([kind]);
	const seen = new Set<AssembledNode>();
	const visit = (values: readonly NodeOrTerminal[]): void => {
		for (const value of values) {
			if (!isNodeRef(value)) continue;
			const member = foldedKindOf(value, ctx);
			const node = nodeOfRef(value, ctx);
			if (member !== undefined && member.foldedInto === kind.foldedInto) reached.add(member);
			const storage = node === undefined || seen.has(node) ? undefined : storageNodeOf(node);
			if (!(storage instanceof AssembledSupertype)) continue;
			seen.add(node!);
			visit(storage.subtypes);
		}
	};
	for (const member of reached) for (const slot of storageNodeOf(member).slots) visit(slot.values);
	return [...reached];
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

function heldFoldsOf(kind: AssembledNode, ctx: NodesCtx): HeldFoldShape {
	return heldFoldShape(
		kind.kind,
		storageNodeOf(kind).slots.flatMap((slot) =>
			slot.values.flatMap((value) => {
				const member = isNodeRef(value) ? foldedKindOf(value, ctx) : undefined;
				return member === undefined || !isNodeRef(value) ? [] : [{ slot: slot.name, fold: isUnresolvedRef(value.node) ? value.node.name : value.node.kind, kind: member.kind }];
			})
		)
	);
}

function mergeRefusal({ display, kinds, reason }: { readonly display: AssembledNode; readonly kinds: readonly string[]; readonly reason: string }): EmitShapeFailure {
	return { code: 'merge-shape-differs', ownerKind: display.kind, message: `merge '${display.kind}': ${reason}`, details: { merge: display.kind, kinds } };
}

function copyRefusal({ copy, source, reason }: { readonly copy: AssembledNode; readonly source: AssembledNode; readonly reason: string }): EmitShapeFailure {
	return {
		code: 'shown-copy-not-narrowing',
		ownerKind: copy.kind,
		message: `${copy.kind} is shown as ${surfaceNodeOf(source).kind} but does not narrow it: ${reason}; give it a visible name of its own with alias(copy(…), $.<name>)`,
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

type CopyDecision = { readonly folds: 'narrowed' | 'whole' } | { readonly refused: string };

const NARROWED: CopyDecision = { folds: 'narrowed' };
const WHOLE: CopyDecision = { folds: 'whole' };

interface Place {
	readonly at: string;
	readonly refs: readonly NodeBackedRef[];
}

function* placesOf(nodes: ReadonlyMap<string, AssembledNode>): Generator<Place> {
	for (const node of nodes.values()) {
		if (node.modelType === 'alias') continue;
		for (const slot of node.slots) yield { at: `${node.kind}.${slot.name}`, refs: slot.values.filter(isNodeRef) };
		if (node instanceof AssembledSupertype) yield { at: node.kind, refs: node.subtypes.filter(isNodeRef) };
	}
}

function* slotRefsOf(nodes: ReadonlyMap<string, AssembledNode>): Generator<NodeBackedRef> {
	for (const { refs } of placesOf(nodes)) yield* refs;
}

interface CopyPlaces {
	readonly beside: ReadonlyMap<string, string>;
	readonly alone: ReadonlyMap<string, string>;
}

function copyPlacesOf(shown: ReadonlyMap<string, ShownCopy>, nodes: ReadonlyMap<string, AssembledNode>, storedKindOf: StoredKindOf): CopyPlaces {
	const beside = new Map<string, string>();
	const alone = new Map<string, string>();
	for (const { at, refs } of placesOf(nodes)) {
		const kinds = refs.map(storedKindOf);
		const copies = kinds.filter((kind) => shown.has(kind));
		if (copies.length === 0) continue;
		const held = new Set(kinds.flatMap((kind) => (shown.has(kind) ? [] : concreteKindsOf(kind, { nodes }))));
		for (const kind of copies) {
			const places = held.has(shown.get(kind)!.source.kind) ? beside : alone;
			if (!places.has(kind)) places.set(kind, at);
		}
	}
	return { beside, alone };
}

type StoredKindOf = (ref: NodeBackedRef) => string;

function storedKindsOf(nodes: ReadonlyMap<string, AssembledNode>): StoredKindOf {
	const kindOfId = new Map([...nodes.values()].flatMap((node) => (node.kindId === undefined || isMergeDisplay(node) ? [] : [[node.kindId, node.kind] as const])));
	return (ref) => {
		const node = nodeOfRef(ref, { nodes });
		const stored = node !== undefined && isMergeDisplay(node) && ref.storageKindId !== undefined ? kindOfId.get(ref.storageKindId) : undefined;
		return stored ?? storageKindOfRef(ref.node);
	};
}

function shownCopiesOf(nodes: ReadonlyMap<string, AssembledNode>, storedKindOf: StoredKindOf): ReadonlyMap<string, ShownCopy> {
	const shown = new Map<string, ShownCopy>();
	for (const ref of slotRefsOf(nodes)) {
		if (ref.copyOf === undefined) continue;
		const [copy, source] = [nodes.get(storedKindOf(ref)), nodes.get(ref.copyOf)];
		if (copy === undefined || source === undefined || copy.modelType === 'alias' || source.modelType === 'alias') continue;
		const asSource = source.foldedInto === undefined ? ref.parseKindId === source.kindId : nodeOfRef(ref, { nodes }) === source.foldedInto;
		if (copy.surfaceHidden || isNamelessCopy(copy) || !asSource) continue;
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

const heldSlotNames = ({ slots }: StorageNode): ReadonlySet<string> => new Set(slots.map(({ name }) => name));

function heldSourceRule({ copy, source }: ShownCopy, rules: NormalizedRules): RenderRule | undefined {
	const rule = rules[source.kind];
	return rule === undefined ? undefined : withoutLeftOut(rule, heldSlotNames(copy));
}

function comparedShapes({ copy, source }: ShownCopy, ctx: Pick<FoldFacts, 'nodes' | 'rules'>): Readonly<Record<'copy' | 'source', MergeShape>> {
	const armsCompared = choosesContentArms(copy) && choosesContentArms(source);
	const shape = (node: StorageNode): MergeShape => {
		const { template, ...whole } = shapeOf(node, ctx);
		const slots = node.slots.map((slot, at) => ({ ...whole.slots[at]!, maximum: slotMaximum(slot) }));
		return { ...whole, slots, ...(armsCompared || template === undefined ? {} : { template }) };
	};
	const [ours, theirs, held] = [shape(copy), shape(source), heldSourceRule({ copy, source }, ctx.rules)];
	if (held === undefined || held === ctx.rules[source.kind]) return { copy: ours, source: theirs };
	const names = heldSlotNames(copy);
	return { copy: ours, source: { ...theirs, slots: theirs.slots.filter(({ name, required }) => required || names.has(name)), template: layoutOf(held) } };
}

const wideningBetween = ({ copy, source }: ShownCopy, ctx: FoldCtx): string | undefined => {
	const [ours, theirs] = [ctx.rules[copy.kind], heldSourceRule({ copy, source }, ctx.rules)];
	return ours === undefined || theirs === undefined ? 'its rule is not known' : wideningOf({ copy: ours, source: theirs, slot: source.slots[0]?.name ?? '' }, ctx);
};

type NormalizedRules = Readonly<Record<string, RenderRule>>;

type FoldFacts = Pick<FoldCtx, 'nodes' | 'rules' | 'derive' | 'heldKindOf'>;

interface FoldCtx extends NarrowingCtx {
	readonly rules: NormalizedRules;
}

interface CopyFoldInput {
	readonly facts: FoldFacts;
	readonly shown: ReadonlyMap<string, ShownCopy>;
}

const wholeOfCopies = (whole: ReadonlySet<string>, shown: ReadonlyMap<string, ShownCopy>): KindOf => (kind) => (whole.has(kind) ? shown.get(kind)!.source.kind : kind);

function wholeCopiesOf({ facts, shown }: CopyFoldInput): ReadonlySet<string> {
	const whole = new Set(shown.keys());
	const plain: FoldCtx = { ...facts, wholeOf: wholeOfCopies(whole, shown), foldOf: (kind) => kind, heldWithin: (kind, held) => held.has(kind) };
	const narrows = (pair: ShownCopy): boolean => {
		const shapes = comparedShapes(pair, facts);
		return copyDifference(shapes.source, asSourceHolds(shapes)) === undefined && wideningBetween(pair, plain) === undefined;
	};
	const ctx: FoldCtx = { ...plain, foldOf: (kind) => (shown.has(kind) && !whole.has(kind) && narrows(shown.get(kind)!) ? shown.get(kind)!.source.kind : kind) };
	const admitsWhole = ({ copy, source }: ShownCopy): boolean => {
		if (compoundOf(copy) === undefined || compoundOf(source) === undefined) return false;
		const shapes = comparedShapes({ copy, source }, facts);
		return copyDifference(shapes.source, shapes.copy) === undefined && wideningBetween({ copy, source }, ctx) === undefined && wideningBetween({ copy: source, source: copy }, ctx) === undefined;
	};
	runToFixpoint({
		name: 'copies that fold whole',
		cap: whole.size + 1,
		step: () => {
			const narrower = [...whole].filter((kind) => !admitsWhole(shown.get(kind)!));
			for (const kind of narrower) whole.delete(kind);
			return narrower.length > 0;
		}
	});
	return whole;
}

function decideCopyFolds({ facts, shown }: CopyFoldInput): ReadonlyMap<string, CopyDecision> {
	const { nodes } = facts;
	const whole = wholeCopiesOf({ facts, shown });
	const decisions = new Map<string, CopyDecision>([...whole].map((kind) => [kind, WHOLE]));
	const deciding = new Set<string>();
	const holdsText = (value: NodeOrTerminal): boolean => {
		const node = isNodeRef(value) ? nodeOfRef(value, { nodes }) : undefined;
		return node === undefined ? isTerminalValue(value) : isFixedTextLeaf(node);
	};
	const comparing = new Set<string>();
	const heldWithin = (kind: string, held: ReadonlySet<string>): boolean =>
		held.has(kind) ||
		[...held].some((other) => {
			const [copy, source] = [nodes.get(kind), nodes.get(other)];
			const pair = `${kind}\0${other}`;
			if (copy === undefined || source === undefined || copy.modelType === 'alias' || source.modelType === 'alias' || comparing.has(pair)) return false;
			comparing.add(pair);
			const decision = decisionOf({ copy, source });
			comparing.delete(pair);
			return !('refused' in decision);
		});
	const ctx: FoldCtx = {
		...facts,
		wholeOf: wholeOfCopies(whole, shown),
		foldOf: (kind) => (shown.has(kind) && !('refused' in decide(kind)) ? shown.get(kind)!.source.kind : kind),
		heldWithin
	};
	const decisionOf = ({ copy, source }: ShownCopy): CopyDecision => {
		const [ours, theirs] = [compoundOf(copy), compoundOf(source)];
		if (ours === undefined || theirs === undefined) return { refused: 'it is not a compound like its source' };
		const shapes = comparedShapes({ copy, source }, facts);
		const difference = copyDifference(shapes.source, asSourceHolds(shapes));
		if (difference !== undefined) return { refused: `its shape is not the source shape: ${difference}` };
		const fixed = ours.slots.find((slot) => slotMaximum(slot) !== undefined && slot.values.every(holdsText));
		if (fixed !== undefined) return { refused: `${fixed.name} holds only fixed texts, which the source does not store as a list` };
		const widening = wideningBetween({ copy, source }, ctx);
		if (widening !== undefined) return { refused: widening };
		return NARROWED;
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

function linkCopyFolds({ nodes, rules, derive }: FoldInput): void {
	const storedKindOf = storedKindsOf(nodes);
	const shown = shownCopiesOf(nodes, storedKindOf);
	const decisions = decideCopyFolds({ facts: { nodes, rules, derive, heldKindOf: (value) => (isNodeRef(value) ? storedKindOf(value) : (value.resolvedKind ?? (value.value === undefined ? undefined : JSON.stringify(value.value)))) }, shown });
	const refused = [...decisions].flatMap(([kind, decision]) => ('refused' in decision ? [[shown.get(kind)!, decision.refused] as const] : []));
	if (refused.length > 0) throw emitShapeFailures(refused.map(([{ copy, source }, reason]) => copyRefusal({ copy, source, reason })));
	const places = copyPlacesOf(shown, nodes, storedKindOf);
	const besideInPart = [...shown.values()].filter(({ copy }) => decisions.get(copy.kind) !== WHOLE && places.beside.has(copy.kind) && places.alone.has(copy.kind));
	if (besideInPart.length > 0)
		throw emitShapeFailures(
			besideInPart.map(({ copy, source }) => ({
				code: 'shown-copy-beside-source-in-part',
				ownerKind: copy.kind,
				message: `${copy.kind} is shown as ${surfaceNodeOf(source).kind} and narrows it, and it stands beside ${source.kind} at ${places.beside.get(copy.kind)} but without it at ${places.alone.get(copy.kind)}: where both stand, one text reads as either kind; hold a copy of its own at each of the two places`,
				details: { copy: copy.kind, source: source.kind, beside: places.beside.get(copy.kind)!, alone: places.alone.get(copy.kind)! }
			}))
		);
	const refsOfCopies = new Map([...slotRefsOf(nodes)].flatMap((ref) => (shown.has(storedKindOf(ref)) ? [[ref, shown.get(storedKindOf(ref))!] as const] : [])));
	for (const { copy, source } of shown.values()) {
		const display = storageNodeOf(surfaceNodeOf(source));
		copy.foldedInto = display;
		copy.foldedCopyOf = source;
		copy.standsBesideSource = places.beside.has(copy.kind) && !places.alone.has(copy.kind) ? true : undefined;
		copy.foldsWhole = copy.standsBesideSource === true || decisions.get(copy.kind) === WHOLE;
		copy.userFacing = false;
		copy.irKey = undefined;
		if (copy.standsBesideSource !== true) display.foldedKinds = [...(display.foldedKinds ?? [display]), copy];
	}
	for (const [ref, fold] of refsOfCopies) pointRefAt(ref, surfaceNodeOf(fold.source));
	const besideRefs = new Set<NodeOrTerminal>([...refsOfCopies].flatMap(([ref, { copy }]) => (copy.standsBesideSource === true ? [ref] : [])));
	if (besideRefs.size > 0) for (const node of nodes.values()) withoutValues(node, besideRefs);
}

function withoutValues(node: AssembledNode, gone: ReadonlySet<NodeOrTerminal>): void {
	if (node.modelType === 'alias' || !node.slots.some((slot) => slot.values.some((value) => gone.has(value)))) return;
	const kept = (slot: AssembledNonterminal): AssembledNonterminal =>
		slot.values.some((value) => gone.has(value))
			? Object.assign(Object.create(Object.getPrototypeOf(slot)) as AssembledNonterminal, slot, { values: slot.values.filter((value) => !gone.has(value)) })
			: slot;
	(node as unknown as { _slots: readonly AssembledNonterminal[] })._slots = Object.freeze(node.slots.map(kept));
}

function linkExternalFolds(nodes: ReadonlyMap<string, AssembledNode>, idFolds: ReadonlyMap<number, readonly number[]>): void {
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
			token.foldedInto = source;
			token.userFacing = false;
			token.irKey = undefined;
			source.foldedKinds = [...(source.foldedKinds ?? [source]), token];
			sources.set(token.kind, source);
		}
	}
	for (const ref of slotRefsOf(nodes)) {
		const source = sources.get(storageKindOfRef(ref.node));
		if (source !== undefined) pointRefAt(ref, source);
	}
}

function pointRefAt(ref: NodeBackedRef, node: StorageNode | AssembledNode): void {
	const held = ref as { node: AssembledNode | UnresolvedRef; copyOf?: string };
	held.node = isUnresolvedRef(ref.node) ? { kind: 'unresolved-ref', name: node.kind } : node;
	delete held.copyOf;
	delete ref.storage;
}

function linkFold(display: StorageNode, fold: readonly string[], nodes: ReadonlyMap<string, AssembledNode>, idFolds: ReadonlyMap<number, readonly number[]>, foldPlaces: ReadonlyMap<string, string>): void {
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
		member.foldPlace = foldPlaces.get(member.kind);
	}
	const heldOf = (slot: AssembledNonterminal): readonly AssembledNonterminal[] => kinds.flatMap((member) => member.slots.filter((held) => held.name === slot.name));
	display.foldedKinds = kinds;
	(display as { kindEntry?: unknown }).kindEntry ??= first.kindEntry;
	(display as unknown as { _slots: readonly AssembledNonterminal[] })._slots = Object.freeze(display.slots.map((slot) => withHeldSlots(slot, heldOf(slot))));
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
		values: everyKindNeedsTwo ? values : withoutMinimum(values)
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
