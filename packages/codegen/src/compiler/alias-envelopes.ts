import { foldDisplays, type KindDisplay } from './fold-displays.ts';
import { emitShapeFailure, emitShapeFailures, type EmitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import { CHOICE, SEQ, SUPERTYPE, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { isRepeatedMultiplicity } from '@sittir/model/multiplicity';
import type { AnyRule, RenderRule, Rule, SimplifiedRule, SymbolRule } from '@sittir/model/rule';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { type GeneratedKindEntry } from '../dsl/symbol-table.ts';
import { findEntryForKindName } from '@sittir/model/symbol-table';
import type { DisplayUnions } from '@sittir/model/node-model-members';
import { withOwnAnnotations } from '../dsl/annotations.ts';
import { absorbAlignedIds, reownRuleIds, withKindFacts } from '../dsl/rule-attrs.ts';
import { runToFixpoint } from './fixpoint.ts';
import { asSourceHolds, isSlotLayout, layoutOf, mergeDifference, type MergeShape } from './merge-shape.ts';
import { AbstractAssembledCompound, AssembledSupertype, aliasContentRefs, concreteKindsOf, foldedKindOf, isAliasEnvelopeKind, isFixedTextLeaf, isMergeDisplay, isMultiple, isNamelessCopy, isNodeRef, isRequired, isTerminalValue, isUnresolvedRef, nodeOfRef, slotMaximum, slotMinimum, storageKindOfRef, storageKindOfValue, storageNodeOf, surfaceNodeOf, type AssembledNode, type AssembledNonterminal, type NodeBackedRef, type NodeOrTerminal, type NodesCtx, type StorageNode } from './model/node-map.ts';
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

export function linkFolds(nodes: ReadonlyMap<string, AssembledNode>, folds: ReadonlyMap<string, readonly string[]>, idFolds: ReadonlyMap<number, readonly number[]> = new Map()): void {
	for (const [kind, fold] of folds) {
		const node = nodes.get(kind);
		if (node !== undefined && node.modelType !== 'alias') linkFold(node, fold, nodes, idFolds);
	}
	linkCopyFolds(nodes);
	const ctx: NodesCtx = { nodes };
	const refused = [...nodes.values()].flatMap((display) => {
		if (!isMergeDisplay(display)) return [];
		const kinds = display.foldedKinds;
		const difference = heldFoldDifference(kinds, ctx);
		return difference === undefined ? [] : [mergeRefusal({ display, kinds: kinds.map((kind) => kind.kind), reason: difference })];
	});
	if (refused.length > 0) throw emitShapeFailures(refused);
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
		message: `${copy.kind} is shown as ${surfaceNodeOf(source).kind} but does not narrow it: ${reason}; give it a visible name of its own with alias(copy(…), $.<name>)`,
		details: { copy: copy.kind, source: source.kind }
	};
}

function shapeOf(node: StorageNode): MergeShape {
	return {
		kind: node.kind,
		slots: node.slots.map((slot) => ({ name: slot.name, required: isRequired(slot), multiple: isMultiple(slot) })),
		...(node instanceof AbstractAssembledCompound ? { template: node.templateLayout } : {})
	};
}

function choosesContentArms(node: StorageNode): boolean {
	if (!(node instanceof AbstractAssembledCompound) || node.slots.length !== 1) return false;
	const values = node.slots[0]!.values;
	return values.every(isNodeRef) && JSON.stringify(node.templateLayout) === JSON.stringify({ CHOICE: values.map((value) => ({ SYMBOL: storageKindOfRef(value.node) })) });
}

interface ShownCopy {
	readonly copy: StorageNode;
	readonly source: StorageNode;
}

type CopyDecision = { readonly folds: 'narrowed' | 'whole' } | { readonly refused: string };

const NARROWED: CopyDecision = { folds: 'narrowed' };
const WHOLE: CopyDecision = { folds: 'whole' };

function* slotRefsOf(nodes: ReadonlyMap<string, AssembledNode>): Generator<NodeBackedRef> {
	for (const node of nodes.values()) {
		if (node.modelType === 'alias') continue;
		const held = [...node.slots.map((slot) => slot.values), ...(node instanceof AssembledSupertype ? [node.subtypes] : [])];
		for (const values of held) for (const value of values) if (isNodeRef(value)) yield value;
	}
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

function comparedShapes({ copy, source }: ShownCopy): Readonly<Record<'copy' | 'source', MergeShape>> {
	const armsCompared = choosesContentArms(copy) && choosesContentArms(source);
	const shape = (node: StorageNode): MergeShape => {
		const { template, ...whole } = shapeOf(node);
		const slots = node.slots.map((slot, at) => ({ ...whole.slots[at]!, minimum: slotMinimum(slot), maximum: slotMaximum(slot) }));
		return { ...whole, slots, ...(armsCompared || template === undefined ? {} : { template }) };
	};
	return { copy: shape(copy), source: shape(source) };
}

type KindOf = (kind: string) => string;
interface ItemCount {
	readonly least: number;
	readonly most: number;
}

interface AdmittedKind {
	readonly held: ReadonlySet<string>;
	readonly counts: readonly ItemCount[];
}

type AdmittedKinds = ReadonlyMap<string, AdmittedKind>;

interface AdmittedCtx extends NodesCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
	readonly storedKindOf: StoredKindOf;
	readonly wholeOf: KindOf;
	readonly foldOf: KindOf;
}

const countOf = ({ multiplicity, minimum, maximum }: NodeOrTerminal): ItemCount => (isRepeatedMultiplicity(multiplicity) ? { least: minimum ?? 1, most: maximum ?? Infinity } : { least: 1, most: 1 });

function covers(counts: readonly ItemCount[], { least, most }: ItemCount): boolean {
	let next = least;
	for (const count of [...counts].sort((a, b) => a.least - b.least)) {
		if (count.least > next) return false;
		if (count.most >= most) return true;
		next = Math.max(next, count.most + 1);
	}
	return false;
}

const countWords = ({ least, most }: ItemCount): string => (most === 1 ? 'one' : `${least === 2 ? 'two' : 'one'} or more`);

function admittedKinds(slot: AssembledNonterminal, { nodes, storedKindOf, wholeOf, foldOf }: AdmittedCtx): AdmittedKinds {
	const heldBy = (value: NodeOrTerminal): string | undefined => (isNodeRef(value) ? storedKindOf(value) : storageKindOfValue(value));
	const inArms = (slot.armValues ?? []).flat();
	const kinds = new Map<string, { readonly held: Set<string>; readonly counts: ItemCount[] }>();
	for (const value of slot.values) {
		const held = heldBy(value);
		if (held === undefined) continue;
		const counted = inArms.filter((each) => heldBy(each) === held);
		const stored = wholeOf(held);
		const kind = foldOf(stored);
		const concrete = nodes.has(kind) ? concreteKindsOf(kind, { nodes }).map(wholeOf) : [];
		for (const each of concrete.length === 0 ? [kind] : concrete) {
			const admitted = kinds.get(each) ?? kinds.set(each, { held: new Set(), counts: [] }).get(each)!;
			admitted.held.add(kind === stored ? each : stored);
			admitted.counts.push(...(counted.length === 0 ? [value] : counted).map(countOf));
		}
	}
	return kinds;
}

function sameKinds(a: AdmittedKinds, b: AdmittedKinds): boolean {
	const within = (own: AdmittedKind, other: AdmittedKind | undefined): boolean => other !== undefined && [...own.held].every((each) => other.held.has(each)) && own.counts.every((count) => covers(other.counts, count));
	return a.size === b.size && [...a].every(([kind, own]) => within(own, b.get(kind)) && within(b.get(kind)!, own));
}

const wholeOfCopies = (whole: ReadonlySet<string>, shown: ReadonlyMap<string, ShownCopy>): KindOf => (kind) => (whole.has(kind) ? shown.get(kind)!.source.kind : kind);

function wholeCopiesOf(nodes: ReadonlyMap<string, AssembledNode>, shown: ReadonlyMap<string, ShownCopy>, storedKindOf: StoredKindOf): ReadonlySet<string> {
	const whole = new Set(shown.keys());
	const ctx: AdmittedCtx = { nodes, storedKindOf, wholeOf: wholeOfCopies(whole, shown), foldOf: (kind) => kind };
	const admitsWhole = (pair: ShownCopy): boolean => {
		const [ours, theirs] = [compoundOf(pair.copy), compoundOf(pair.source)];
		if (ours === undefined || theirs === undefined) return false;
		const shapes = comparedShapes(pair);
		return (
			mergeDifference(shapes.source, shapes.copy) === undefined &&
			ours.slots.every((slot) => sameKinds(admittedKinds(slot, ctx), admittedKinds(theirs.slots.find((each) => each.name === slot.name)!, ctx)))
		);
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

function decideCopyFolds(nodes: ReadonlyMap<string, AssembledNode>, shown: ReadonlyMap<string, ShownCopy>, storedKindOf: StoredKindOf): ReadonlyMap<string, CopyDecision> {
	const whole = wholeCopiesOf(nodes, shown, storedKindOf);
	const decisions = new Map<string, CopyDecision>([...whole].map((kind) => [kind, WHOLE]));
	const deciding = new Set<string>();
	const holdsText = (value: NodeOrTerminal): boolean => {
		const node = isNodeRef(value) ? nodeOfRef(value, { nodes }) : undefined;
		return node === undefined ? isTerminalValue(value) : isFixedTextLeaf(node);
	};
	const ctx: AdmittedCtx = {
		nodes,
		storedKindOf,
		wholeOf: wholeOfCopies(whole, shown),
		foldOf: (kind) => (shown.has(kind) && !('refused' in decide(kind)) ? shown.get(kind)!.source.kind : kind)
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
	const decisionOf = ({ copy, source }: ShownCopy): CopyDecision => {
		const [ours, theirs] = [compoundOf(copy), compoundOf(source)];
		if (ours === undefined || theirs === undefined) return { refused: 'it is not a compound like its source' };
		const shapes = comparedShapes({ copy, source });
		const difference = mergeDifference(shapes.source, asSourceHolds(shapes));
		if (difference !== undefined) return { refused: `its shape is not the source shape: ${difference}` };
		for (const slot of ours.slots) {
			if (slotMaximum(slot) !== undefined && slot.values.every(holdsText)) return { refused: `${slot.name} holds only fixed texts, which the source does not store as a list` };
			const admitted = admittedKinds(theirs.slots.find((each) => each.name === slot.name)!, ctx);
			const own = admittedKinds(slot, ctx);
			const extra = [...own.keys()].filter((kind) => !admitted.has(kind));
			if (extra.length > 0) return { refused: `${slot.name} admits ${extra.sort().join(', ')}, which the source slot does not` };
			for (const [kind, { held, counts }] of own) {
				const source = admitted.get(kind)!;
				const only = (): string => [...source.held].sort().join(', ');
				if (!source.held.has(kind)) {
					if (held.has(kind)) return { refused: `${slot.name} holds any ${kind}, where the source slot holds only ${only()}` };
					const outside = [...held].find((each) => !heldWithin(each, source.held));
					if (outside !== undefined) return { refused: `${slot.name} holds ${outside}, which is not within the ${only()} the source slot holds` };
				}
				const uncovered = counts.find((count) => !covers(source.counts, count));
				if (uncovered !== undefined) return { refused: `${slot.name} holds ${countWords(uncovered)} ${kind}, where the source slot holds ${source.counts.map(countWords).join(', or ')}` };
			}
		}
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

function linkCopyFolds(nodes: ReadonlyMap<string, AssembledNode>): void {
	const storedKindOf = storedKindsOf(nodes);
	const shown = shownCopiesOf(nodes, storedKindOf);
	const decisions = decideCopyFolds(nodes, shown, storedKindOf);
	const refused = [...decisions].flatMap(([kind, decision]) => ('refused' in decision ? [[shown.get(kind)!, decision.refused] as const] : []));
	if (refused.length > 0) throw emitShapeFailures(refused.map(([{ copy, source }, reason]) => copyRefusal({ copy, source, reason })));
	const refsOfCopies = new Map([...slotRefsOf(nodes)].flatMap((ref) => (shown.has(storedKindOf(ref)) ? [[ref, shown.get(storedKindOf(ref))!] as const] : [])));
	for (const { copy, source } of shown.values()) {
		const display = storageNodeOf(surfaceNodeOf(source));
		copy.foldedInto = display;
		copy.foldedCopyOf = source;
		copy.foldsWhole = decisions.get(copy.kind) === WHOLE;
		copy.userFacing = false;
		copy.irKey = undefined;
		display.foldedKinds = [...(display.foldedKinds ?? [display]), copy];
	}
	for (const [ref, fold] of refsOfCopies) {
		const held = ref as { node: AssembledNode | UnresolvedRef; copyOf?: string };
		const display = surfaceNodeOf(fold.source);
		held.node = isUnresolvedRef(ref.node) ? { kind: 'unresolved-ref', name: display.kind } : display;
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
	for (const member of kinds) {
		const difference = mergeDifference(shapeOf(first), shapeOf(member));
		if (difference !== undefined) throw emitShapeFailure(mergeRefusal({ display, kinds: fold, reason: difference }));
		member.foldedInto = display;
		member.userFacing = false;
	}
	display.foldedKinds = kinds;
	(display as { kindEntry?: unknown }).kindEntry ??= first.kindEntry;
	(display as unknown as { _slots: readonly AssembledNonterminal[] })._slots = Object.freeze(
		display.slots.map((slot) => withHeldValues(slot, kinds.flatMap((member) => member.slots.filter((held) => held.name === slot.name).flatMap((held) => held.values))))
	);
}

function valueKey(value: NodeOrTerminal): string {
	if ('value' in value && typeof value.value === 'string') return `t:${value.value}`;
	const { node, storageKindId } = value as { readonly node?: AssembledNode | UnresolvedRef; readonly storageKindId?: number };
	return node === undefined ? '?' : `${isUnresolvedRef(node) ? `u:${node.name}` : `n:${node.kind}`}#${storageKindId ?? ''}`;
}

function withHeldValues(slot: AssembledNonterminal, held: readonly NodeOrTerminal[]): AssembledNonterminal {
	return Object.assign(Object.create(Object.getPrototypeOf(slot)) as AssembledNonterminal, slot, { values: heldUnion(slot.values, held) });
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
