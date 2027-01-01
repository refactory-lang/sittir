import { nameChangeAt } from './name-text.ts';
import type { NodeMap } from '../types.ts';
import { guaranteesOne } from '@semmetree/model/multiplicity';
import { CHOICE, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { RenderRule } from '@semmetree/model/rule';
import { AbstractAssembledCompound, AssembledSupertype, foldedKindOf, canonicalSeparatedListField, isFixedTextLeaf, isFoldedCopy, isMultiple, nodeOfRef, isRequired, ownedSlotsOf, slotWrittenAt, type NodeBackedRef } from './node-map.ts';
import { matchesWordShape } from '../../util/word-matcher.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import { bareInteriorText, isOwnText } from './interior.ts';
import { defaultFormOf, pinnedPropertiesOf } from './refine-forms.ts';
import { heldSlotOf, onlyNodeKind } from './wrapper-chain.ts';
import type { KindEnumEntry } from './kind-discriminant.ts';
import type { AssembledNode, AssembledNonterminal } from './node-map.ts';
import { constructorHolderOf } from './factories.ts';
import { bareValueSlot, classifyChildFactorySurface, classifyFactoryShape, fromBareInput, isSlotBearingCompound, lexedContentSlot, soleSlotFacts, transparentContentKindNames, transparentWrapperContentSlot, classifyKindsForResolver } from './shared.ts';
import { classifyFromEmission } from './shared.ts';
import { AssembledList, AssembledEnvelope, AssembledEnum, holdsFixedText, isNodeRef, isTerminalValue, storageKindIdByNameOf, storageKindOfRef, storageNodeOf } from './node-map.ts';
import type { NodeOrTerminal } from './node-map.ts';
import { expandAndDedupeContentTypes, slotKindNames } from './slot-kinds.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';

export function transparentEnvelopeTextLeaves(node: AssembledNode, nodeMap: NodeMap): readonly string[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledEnvelope) || !(node.modelType === 'supertypeEnvelope' || (storageNodeOf(node).modelType === 'envelope' && node.surfaceHidden))) return [];
	if (node.fromFunctionName === undefined || nodeStorage.slots.length !== 1) return [];
	const { leafKinds, branchKinds } = slotResolverKinds(nodeStorage.slots[0]!, nodeMap);
	return [...leafKinds, ...branchKinds.filter((kind) => isOwnText(nodeMap.nodes.get(kind)!))];
}

export function slotResolverKinds(field: { values: readonly NodeOrTerminal[] }, nodeMap: NodeMap): ReturnType<typeof classifyKindsForResolver> {
	return classifyKindsForResolver(expandAndDedupeContentTypes(slotKindNames(field), nodeMap, storageKindIdByNameOf(field)), nodeMap);
}

export function holdsList(kind: AssembledNode, nodeMap: NodeMap, within: ReadonlySet<AssembledNode> = new Set()): boolean {
	const storage = storageNodeOf(kind);
	if (storage instanceof AssembledList) return true;
	if (!isSlotBearingCompound(storage) || within.has(kind)) return false;
	return storage.slots.some((slot) => {
		const only = isMultiple(slot) ? undefined : soleKindOf(slot, nodeMap);
		return isMultiple(slot) || (only !== undefined && holdsList(only, nodeMap, new Set([...within, kind])));
	});
}

export function soleKindOf(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const kind = onlyNodeKind(slot);
	return kind === undefined ? undefined : nodeMap.nodes.get(kind);
}

interface DefaultedSlot {
	readonly values: readonly NodeOrTerminal[];
	readonly optionDefaultArm?: string;
}

function heldGroupDefaults(
	field: { readonly values: readonly NodeOrTerminal[] },
	nodeMap: NodeMap,
	defaultOf: (group: AssembledSupertype) => NodeBackedRef | undefined
): readonly string[] {
	return field.values.flatMap((v) => {
		const node = isNodeRef(v) ? nodeMap.nodes.get(storageKindOfRef(v.node)) : undefined;
		const group = node === undefined ? undefined : storageNodeOf(node);
		const chosen = group instanceof AssembledSupertype ? defaultOf(group) : undefined;
		return chosen === undefined ? [] : [storageKindOfRef(chosen.node)];
	});
}

export function defaultArmKindOf(
	field: DefaultedSlot,
	nodeMap: NodeMap
): string | undefined {
	const declared = field.optionDefaultArm;
	if (declared !== undefined) {
		const chosen = field.values.find((v) => isNodeRef(v) && (v.variant ?? v.resolvedKind) === declared);
		if (chosen !== undefined && isNodeRef(chosen)) return storageKindOfRef(chosen.node);
	}
	const preferred = heldGroupDefaults(field, nodeMap, (group) => group.optionDefaultSubtype);
	if (preferred.length === 1) return preferred[0];
	const flagged = field.values.filter((v) => v.default === true && isNodeRef(v));
	if (flagged.length > 1) {
		const names = flagged.filter(isNodeRef).map((v) => storageKindOfRef(v.node));
		throw emitShapeFailure({
			code: 'arm-default-conflict',
			message: `${flagged.length} arms are declared the default (${names.join(', ')}); pick one`,
			details: { arms: names }
		});
	}
	const first = flagged[0];
	if (first !== undefined && isNodeRef(first)) return storageKindOfRef(first.node);
	const flaggedInGroups = preferred.length > 0 ? [] : heldGroupDefaults(field, nodeMap, (group) => group.defaultVariantSubtype);
	return flaggedInGroups.length === 1 ? flaggedInGroups[0] : undefined;
}

export function wrapsChildren(node: AssembledNode, nodeMap: NodeMap): boolean {
	if (node.rawFactoryName === undefined || node.foldedInto !== undefined || (node.surfaceHidden && !node.userFacing)) return false;
	return storageNodeOf(node) instanceof AssembledList || classifyChildFactorySurface(node, nodeMap) !== null;
}

export function defaultArrayKind(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const kind = defaultArmKindOf(slot, nodeMap);
	return kind === undefined ? undefined : arrayKindOf(slot, kind, nodeMap);
}

export function arrayKindAt(slot: AssembledNonterminal, nodeMap: NodeMap, within: ReadonlySet<AssembledNode> = new Set()): AssembledNode | undefined {
	const { branchKinds } = slotResolverKinds(slot, nodeMap);
	const kind = branchKinds.length === 1 ? branchKinds[0] : defaultArmKindOf(slot, nodeMap);
	return kind === undefined ? undefined : arrayKindOf(slot, kind, nodeMap, within);
}

function arrayKindOf(slot: AssembledNonterminal, kind: string, nodeMap: NodeMap, within: ReadonlySet<AssembledNode> = new Set()): AssembledNode | undefined {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || within.has(node) || !wrapsChildren(node, nodeMap)) return undefined;
	const { holder, kind: target } = constructorHolderOf(slot, node, nodeMap);
	const sole = soleSlotFacts(target, nodeMap);
	const takes = storageNodeOf(target) instanceof AssembledList || (sole !== null && (sole.multiple || arrayKindAt(heldSlotOf(holder, sole.slot, nodeMap), nodeMap, new Set([...within, node])) !== undefined));
	return takes ? node : undefined;
}

export function arrayFormAt(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const { list, forms } = armsOf(slot, nodeMap);
	const [form, ...others] = list === undefined ? [] : (forms.get(list) ?? []);
	if (form === undefined || others.length > 0) return undefined;
	const items = kindsTakenAsItem(form, nodeMap);
	return [...kindsTakenAsItem(list!, nodeMap)].every((kind) => items.has(kind)) ? undefined : nodeMap.nodes.get(form);
}

type HeldPerNodeMap<K, V> = WeakMap<NodeMap, Map<K, V>>;

function heldOrFound<K, V>(known: HeldPerNodeMap<K, V>, nodeMap: NodeMap, key: K, find: () => V): V {
	const held = known.get(nodeMap) ?? new Map<K, V>();
	known.set(nodeMap, held);
	if (held.has(key)) return held.get(key)!;
	const found = find();
	held.set(key, found);
	return found;
}

const armsByNodeMap: HeldPerNodeMap<AssembledNonterminal, ResolvedArms> = new WeakMap();

export interface ResolvedArms extends ReturnType<typeof classifyKindsForResolver> {
	readonly defaultArm: string | undefined;
	readonly list: string | undefined;
	readonly forms: ReadonlyMap<string, readonly string[]>;
}

export function armsOf(slot: AssembledNonterminal, nodeMap: NodeMap): ResolvedArms {
	return heldOrFound(armsByNodeMap, nodeMap, slot, () => ({ ...slotResolverKinds(slot, nodeMap), defaultArm: defaultArmKindOf(slot, nodeMap), list: arrayKindAt(slot, nodeMap)?.kind, forms: narrowerFormsAt(slot, nodeMap) }));
}

function heldRefsOf(values: readonly NodeOrTerminal[], nodeMap: NodeMap, entered: Set<AssembledNode> = new Set()): readonly NodeBackedRef[] {
	return values.filter(isNodeRef).flatMap((ref) => {
		const storage = storageNodeOf(nodeOfRef(ref, nodeMap));
		if (!(storage instanceof AssembledSupertype)) return [ref];
		if (entered.has(storage)) return [];
		entered.add(storage);
		return heldRefsOf(storage.subtypes, nodeMap, entered);
	});
}

function narrowerFormsAt(slot: { readonly values: readonly NodeOrTerminal[] }, nodeMap: NodeMap): ReadonlyMap<string, readonly string[]> {
	const forms = new Map<string, Set<string>>();
	const whole = new Set<string>();
	for (const ref of heldRefsOf(slot.values, nodeMap)) {
		const kind = storageKindOfRef(ref.node);
		const form = foldedKindOf(ref, nodeMap)?.kind ?? kind;
		if (form === kind) whole.add(kind);
		else forms.set(kind, (forms.get(kind) ?? new Set()).add(form));
	}
	return new Map([...forms].filter(([kind]) => !whole.has(kind)).map(([kind, held]) => [kind, [...held]]));
}

export interface NodePlacement {
	readonly kind: string;
	readonly taker: string;
	readonly takerWithLeading?: string;
	readonly renames?: true;
}

const placementsByNodeMap: HeldPerNodeMap<AssembledNonterminal, readonly NodePlacement[]> = new WeakMap();

export function nodePlacementsAt(slot: AssembledNonterminal, nodeMap: NodeMap): readonly NodePlacement[] {
	return heldOrFound(placementsByNodeMap, nodeMap, slot, () => placementsWithin(slot, nodeMap, new Set()));
}

function placementsWithin(slot: AssembledNonterminal, nodeMap: NodeMap, entered: ReadonlySet<string>): readonly NodePlacement[] {
	const arms = armsOf(slot, nodeMap);
	const placed = nodesPlacedAt(slot, arms, nodeMap, entered);
	const change = nameChangeAt([...arms.leafKinds, ...arms.branchKinds], nodeMap);
	return change === undefined || placed.some(({ kind }) => kind === change.from.kind) ? placed : [...placed, { kind: change.from.kind, taker: change.to.kind, renames: true }];
}

function nodesPlacedAt(slot: AssembledNonterminal, arms: ResolvedArms, nodeMap: NodeMap, entered: ReadonlySet<string>): readonly NodePlacement[] {
	const own = new Set([...arms.leafKinds, ...arms.branchKinds]);
	const sole = own.size === 1 ? arms.branchKinds[0] : undefined;
	const alone = kindsTakenAlone(nodeMap);
	const formsOf = (branch: string): readonly string[] => arms.forms.get(branch) ?? [branch];
	const reached = new Set(
		sole !== undefined
			? formsOf(sole).flatMap((form) => [...kindsTakenAround(form, nodeMap)])
			: [
					...arms.branchKinds.flatMap(formsOf).flatMap((form) => [...kindsTakenBare(form, nodeMap), ...(alone.get(form) ?? [])]),
					...(arms.list === undefined ? [] : formsOf(arms.list)).flatMap((form) => [...kindsTakenAsItem(form, nodeMap)])
				]
	);
	const insideDefault = new Set(sole === undefined ? kindsPlacedByDefault(arms, nodeMap, entered) : []);
	const itemsOnNewLine = new Set(sole !== undefined || arms.list === undefined ? [] : formsOf(arms.list).flatMap((form) => (opensOnNewLine(form, nodeMap) ? [...kindsTakenAsItem(form, nodeMap)] : [])));
	const placed = [...reached, ...insideDefault].flatMap((kind, at, all) => {
		if (own.has(kind) || all.indexOf(kind) !== at) return [];
		const taker = sole ?? takerOf(kind, arms, nodeMap) ?? (insideDefault.has(kind) && !reached.has(kind) ? arms.defaultArm : undefined);
		if (taker === undefined || !formsOf(taker).some((form) => placesNode(form, kind, nodeMap, new Set()))) return [];
		return [taker !== arms.list && itemsOnNewLine.has(kind) ? { kind, taker, takerWithLeading: arms.list! } : { kind, taker }];
	});
	if (sole === undefined) return [...placed, ...furtherItemsOf(placed, own, arms, nodeMap)];
	const known = new Set([sole, ...wordsHeldAt(slot), ...placed.map(({ kind }) => kind)]);
	const further = new Set(formsOf(sole).flatMap((form) => [...placedInside(form, nodeMap, entered), ...wordsTakenBy(form, nodeMap)]));
	return [...placed, ...[...further].filter((kind) => !known.has(kind)).map((kind) => ({ kind, taker: sole }))];
}

export function takersAt(slot: AssembledNonterminal, nodeMap: NodeMap): ReadonlyMap<string, string> {
	return new Map(nodePlacementsAt(slot, nodeMap).map(({ kind, taker }) => [kind, taker]));
}

export function formsPlacing({ forms }: ResolvedArms, taker: string, kind: string, nodeMap: NodeMap): readonly string[] {
	const held = forms.get(taker) ?? [taker];
	const placing = held.length === 1 ? held : held.filter((form) => placesNode(form, kind, nodeMap, new Set()));
	return placing.length === 0 ? held : placing;
}

function kindsPlacedByDefault({ defaultArm, forms }: ResolvedArms, nodeMap: NodeMap, entered: ReadonlySet<string>): readonly string[] {
	if (defaultArm === undefined || holdsList(nodeMap.nodes.get(defaultArm)!, nodeMap)) return [];
	return (forms.get(defaultArm) ?? [defaultArm]).flatMap((form) => placedInside(form, nodeMap, entered));
}

function placedInside(kind: string, nodeMap: NodeMap, entered: ReadonlySet<string>): readonly string[] {
	const content = entered.has(kind) || storageNodeOf(nodeMap.nodes.get(kind)!).foldsFixedWord === true ? undefined : placedSlotOf(kind, nodeMap);
	return content === undefined ? [] : placementsWithin(content, nodeMap, new Set([...entered, kind])).map((placed) => placed.kind);
}

export function opensAndCloses(kind: string, nodeMap: NodeMap): boolean {
	const rule = nodeMap.normalizedRules[storageNodeOf(nodeMap.nodes.get(kind)!).kind];
	return rule?.type === SEQ && rule.members.length > 1 && [rule.members[0], rule.members.at(-1)].every((end) => end?.type === STRING);
}

function opensOnNewLine(kind: string, nodeMap: NodeMap): boolean {
	const rule = nodeMap.normalizedRules[storageNodeOf(nodeMap.nodes.get(kind)!).kind];
	const first = rule?.type === SEQ ? rule.members[0] : rule;
	return first?.type === SYMBOL && nodeMap.layout.has(first.name);
}

function furtherItemsOf(placed: readonly NodePlacement[], own: ReadonlySet<string>, arms: ResolvedArms, nodeMap: NodeMap): readonly NodePlacement[] {
	const { branchKinds, forms } = arms;
	const formsOf = (branch: string): readonly string[] => forms.get(branch) ?? [branch];
	const taken = new Map(branchKinds.map((branch) => [branch, new Set(formsOf(branch).flatMap((form) => [...kindsTakenAround(form, nodeMap)]))]));
	const known = new Set([...own, ...placed.map(({ kind }) => kind)]);
	return [...taken].flatMap(([taker, items]) => {
		const held = new Set(formsOf(taker).flatMap((form) => contentOf(form, nodeMap)?.holds ?? []));
		const takesAnItem = takesNodeBare(taker, arms, nodeMap) && placed.some((one) => one.taker === taker && items.has(one.kind) && !held.has(one.kind));
		const onlyHere = (kind: string): boolean => [...taken].every(([other, others]) => other === taker || !others.has(kind));
		return takesAnItem ? [...items].filter((kind) => !known.has(kind) && onlyHere(kind)).map((kind) => ({ kind, taker })) : [];
	});
}

export function wordsHeldAt(slot: { readonly values: readonly NodeOrTerminal[] }): readonly string[] {
	return slot.values.flatMap((value) => (isTerminalValue(value) && value.resolvedKind !== undefined && value.resolvedKindId !== undefined ? [value.resolvedKind] : []));
}

function wordsTakenBy(kind: string, nodeMap: NodeMap, entered: ReadonlySet<string> = new Set()): readonly string[] {
	const content = entered.has(kind) || storageNodeOf(nodeMap.nodes.get(kind))?.foldsFixedWord === true ? undefined : placedSlotOf(kind, nodeMap);
	if (content === undefined) return [];
	const within = new Set([...entered, kind]);
	return [...wordsHeldAt(content), ...soleFormsAt(content, nodeMap).flatMap((form) => wordsTakenBy(form, nodeMap, within))];
}

function soleFormsAt(slot: AssembledNonterminal, nodeMap: NodeMap): readonly string[] {
	const { leafKinds, branchKinds, forms } = armsOf(slot, nodeMap);
	const sole = leafKinds.length === 0 && branchKinds.length === 1 ? branchKinds[0]! : undefined;
	return sole === undefined ? [] : (forms.get(sole) ?? [sole]);
}

export function bareNodeKindsOf(slot: AssembledNonterminal, nodeMap: NodeMap): readonly string[] | undefined {
	const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
	return new Set([...leafKinds, ...branchKinds]).size < 2 ? undefined : nodePlacementsAt(slot, nodeMap).flatMap(({ kind, renames }) => (renames === true ? [] : [kind]));
}

export function placedSlotOf(kind: string, nodeMap: NodeMap): AssembledNonterminal | undefined {
	const node = nodeMap.nodes.get(kind);
	return node === undefined ? undefined : (bareSlotOf(node, nodeMap) ?? heldContentSlot(node, nodeMap) ?? listSlotOf(node, nodeMap));
}

export function kindsRefusingBareNodes(slot: AssembledNonterminal, nodeMap: NodeMap): readonly string[] {
	const arms = armsOf(slot, nodeMap);
	return arms.branchKinds.filter((branch) => kindsTakenBare(branch, nodeMap).size > 0 && !takesNodeBare(branch, arms, nodeMap));
}

export function itemSlotAt(slot: AssembledNonterminal, nodeMap: NodeMap, within: ReadonlySet<string> = new Set()): AssembledNonterminal | undefined {
	if (isMultiple(slot)) return slot;
	const { list, forms } = armsOf(slot, nodeMap);
	const content = list === undefined || within.has(list) ? undefined : placedSlotOf(forms.get(list)?.[0] ?? list, nodeMap);
	return content === undefined ? undefined : itemSlotAt(content, nodeMap, new Set([...within, list!]));
}

function takerOf(kind: string, arms: ResolvedArms, nodeMap: NodeMap, entered: ReadonlySet<string> = new Set()): string | undefined {
	const { branchKinds, defaultArm, list, forms } = arms;
	const inAnyForm = (branch: string, test: (form: string) => boolean): boolean => (forms.get(branch) ?? [branch]).some(test);
	const alone = branchKinds.filter((branch) => inAnyForm(branch, (form) => takesAlone(form, kind, nodeMap, entered)));
	const takers = alone.length > 0 ? alone : branchKinds.filter((branch) => inAnyForm(branch, (form) => kindsTakenBare(form, nodeMap).has(kind)));
	if (takers.length === 1) return takesNodeBare(takers[0]!, arms, nodeMap) ? takers[0] : undefined;
	const holdsOne = defaultArm !== undefined && !holdsList(nodeMap.nodes.get(defaultArm)!, nodeMap);
	if (holdsOne && (alone.includes(defaultArm) || inAnyForm(defaultArm, (form) => kindsTakenBare(form, nodeMap).has(kind)))) return defaultArm;
	return list !== undefined && inAnyForm(list, (form) => placesNode(form, kind, nodeMap, entered)) ? list : undefined;
}

const takenBareByNodeMap: HeldPerNodeMap<string, ReadonlySet<string>> = new WeakMap();
const NO_KINDS: ReadonlySet<string> = new Set();

export function kindsTakenBare(kind: string, nodeMap: NodeMap): ReadonlySet<string> {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || storageNodeOf(node).foldsFixedWord === true) return NO_KINDS;
	if (node.foldedInto === undefined && !isFoldedCopy(node)) return node.bareAccepts ?? NO_KINDS;
	return heldOrFound(takenBareByNodeMap, nodeMap, kind, () => acceptedBy(kind, nodeMap, new Set()));
}

export function kindsTakenByDefault(kind: string, nodeMap: NodeMap): ReadonlySet<string> {
	return holdsList(nodeMap.nodes.get(kind)!, nodeMap) ? NO_KINDS : new Set([...kindsTakenBare(kind, nodeMap), ...(kindsTakenAlone(nodeMap).get(kind) ?? [])]);
}

const takenAsItemByNodeMap: HeldPerNodeMap<string, ReadonlySet<string>> = new WeakMap();

export function kindsTakenAsItem(list: string, nodeMap: NodeMap): ReadonlySet<string> {
	return heldOrFound(takenAsItemByNodeMap, nodeMap, list, () => itemsTakenBy(list, nodeMap));
}

function itemsTakenBy(list: string, nodeMap: NodeMap): ReadonlySet<string> {
	const reached = new Set<string>();
	const entered = new Set<string>();
	const enter = (kind: string): void => {
		if (entered.has(kind)) return;
		entered.add(kind);
		for (const inner of kindsTakenBare(kind, nodeMap)) reached.add(inner);
		const content = contentOf(kind, nodeMap);
		for (const inner of content?.holds ?? []) reached.add(inner);
		for (const branch of content?.arms.branchKinds ?? []) for (const form of content!.arms.forms.get(branch) ?? [branch]) enter(form);
	};
	enter(list);
	return new Set([...reached].filter((kind) => placesNode(list, kind, nodeMap, new Set())));
}

function takesAlone(holder: string, kind: string, nodeMap: NodeMap, entered: ReadonlySet<string>): boolean {
	if (entered.has(holder) || !addsNoText(holder, nodeMap)) return false;
	const content = contentOf(holder, nodeMap);
	if (content === undefined || (content.itemWrapper !== undefined && content.itemWrapper !== kind && !addsNoText(content.itemWrapper, nodeMap))) return false;
	if (content.holds.includes(kind)) return true;
	const next = takerOf(kind, content.arms, nodeMap, new Set([...entered, holder]));
	return next !== undefined && (content.arms.forms.get(next) ?? [next]).some((form) => takesAlone(form, kind, nodeMap, new Set([...entered, holder])));
}

function kindsReachedFrom(holder: string, nodeMap: NodeMap): ReadonlySet<string> {
	const reached = new Set<string>();
	const entered = new Set<string>();
	const enter = (kind: string): void => {
		if (entered.has(kind) || !addsNoText(kind, nodeMap)) return;
		entered.add(kind);
		for (const held of kindsTakenBare(kind, nodeMap)) reached.add(held);
		for (const held of contentOf(kind, nodeMap)?.holds ?? []) {
			reached.add(held);
			enter(held);
		}
	};
	enter(holder);
	return reached;
}

const takenAloneByNodeMap = new WeakMap<NodeMap, ReadonlyMap<string, ReadonlySet<string>>>();

export function kindsTakenAlone(nodeMap: NodeMap): ReadonlyMap<string, ReadonlySet<string>> {
	const held = takenAloneByNodeMap.get(nodeMap);
	if (held !== undefined) return held;
	const alone = new Map<string, ReadonlySet<string>>();
	for (const holder of nodeMap.nodes.keys()) {
		const kinds = [...kindsReachedFrom(holder, nodeMap)].filter((kind) => takesAlone(holder, kind, nodeMap, new Set()));
		if (kinds.length > 0) alone.set(holder, new Set(kinds));
	}
	takenAloneByNodeMap.set(nodeMap, alone);
	return alone;
}

const ruleWalker = new RuleWalker<RenderRule>();
const addsNoTextByNodeMap: HeldPerNodeMap<string, boolean> = new WeakMap();

export function addsNoText(kind: string, nodeMap: NodeMap): boolean {
	return heldOrFound(addsNoTextByNodeMap, nodeMap, kind, () => holdsContentAlone(kind, nodeMap));
}

function holdsContentAlone(kind: string, nodeMap: NodeMap): boolean {
	const node = nodeMap.nodes.get(kind);
	const storage = node === undefined ? undefined : storageNodeOf(node);
	const content = node === undefined ? undefined : bareContentSlot(node, nodeMap);
	return (
		storage instanceof AbstractAssembledCompound &&
		content !== undefined &&
		(!(storage instanceof AssembledList) || writesOneItemAlone(storage)) &&
		storage.slots.every((slot) => slot.name === content.name || !isRequired(slot)) &&
		textsOf(writtenBy(kind, nodeMap)).length === 0
	);
}

function writesOneItemAlone(list: AssembledList): boolean {
	return list.minimum <= 1 && !list.terminatedSeparator && !list.singleElementNeedsTrailing && !list.singleElementNeedsLeading;
}

type WrittenPiece = string | AssembledNonterminal | undefined;

const writtenByNodeMap: HeldPerNodeMap<string, readonly WrittenPiece[]> = new WeakMap();

function writtenBy(kind: string, nodeMap: NodeMap): readonly WrittenPiece[] {
	return heldOrFound(writtenByNodeMap, nodeMap, kind, () => {
		const storage = storageNodeOf(nodeMap.nodes.get(kind));
		const root = storage === undefined ? undefined : nodeMap.normalizedRules[storage.kind];
		return storage === undefined || root === undefined ? [] : writtenPieces(root, storage.slots, nodeMap);
	});
}

function writtenPieces(root: RenderRule, slots: readonly AssembledNonterminal[], nodeMap: NodeMap): readonly WrittenPiece[] {
	const owned = { owned: ownedSlotsOf(slots) };
	const rootSlot = slotWrittenAt(root, owned);
	const walk = (rule: RenderRule, value: AssembledNonterminal | undefined): readonly WrittenPiece[] => {
		const slot = rule === root ? undefined : slotWrittenAt(rule, owned);
		if (slot !== undefined) return [slot];
		if (!guaranteesOne(rule.multiplicity) || rule.optionalElement === true) return value === undefined ? ruleWalker.childrenOf(rule).flatMap((child) => walk(child, undefined)).filter((piece) => typeof piece !== 'string') : [value];
		if (rule.type === STRING) return value === undefined ? (rule.value === '' ? [] : [rule.value]) : [value];
		if (rule.type === SYMBOL) return value !== undefined || rule.nonterminal !== false || nodeMap.layout.has(rule.name) ? [value] : [fixedTextOf(rule.name, nodeMap)];
		const children = ruleWalker.childrenOf(rule);
		if (children.length === 0) return [value ?? rule.type];
		const written = children.map((child) => walk(child, rule.type === CHOICE ? value : undefined));
		return rule.type === CHOICE ? (written.find((pieces) => pieces.some((piece) => typeof piece === 'string')) ?? written.flat()) : written.flat();
	};
	return walk(root, rootSlot);
}

function fixedTextOf(kind: string, nodeMap: NodeMap): string {
	const storage = storageNodeOf(nodeMap.nodes.get(kind));
	return storage !== undefined && isFixedTextLeaf(storage) ? storage.text : kind;
}

function textsOf(pieces: readonly WrittenPiece[]): readonly string[] {
	return pieces.filter((piece) => typeof piece === 'string');
}

function isFixedWordKind(kind: string, nodeMap: NodeMap): boolean {
	const storage = storageNodeOf(nodeMap.nodes.get(kind));
	return storage instanceof AssembledEnum || (storage !== undefined && isFixedTextLeaf(storage));
}

function takesNodeBare(branch: string, { leafKinds, branchKinds, defaultArm, forms }: ResolvedArms, nodeMap: NodeMap): boolean {
	const kinds = [...leafKinds, ...branchKinds];
	return kinds.length === 1 || branch === defaultArm || (forms.get(branch) ?? [branch]).some((form) => {
		const pieces = writtenBy(form, nodeMap);
		const content = placedSlotOf(form, nodeMap);
		const at = pieces.findIndex((piece) => piece === content);
		const [before, after] = at < 0 ? [textsOf(pieces), []] : [textsOf(pieces.slice(0, at)), textsOf(pieces.slice(at))];
		const writesWord = [...before, ...after].some((text) => matchesWordShape(text, nodeMap.wordMatcher));
		if (before.length > 0 && after.length > 0 && !writesWord) return true;
		return kinds.filter((kind) => writesWord || !isFixedWordKind(kind, nodeMap)).every((kind) => {
			const texts = textsOf(writtenBy(kind, nodeMap));
			return before.every((text, index) => texts[index] === text) && after.every((text, index) => texts.at(index - after.length) === text);
		});
	});
}

function placesNode(holder: string, kind: string, nodeMap: NodeMap, entered: ReadonlySet<string>): boolean {
	const content = contentOf(holder, nodeMap);
	if (content?.holds.includes(kind) === true) return true;
	if (content === undefined || entered.has(holder)) return false;
	const { branchKinds, leafKinds, forms } = content.arms;
	const within = new Set([...entered, holder]);
	const next = branchKinds.length === 1 && leafKinds.length === 0 ? branchKinds[0] : takerOf(kind, content.arms, nodeMap, within);
	return next !== undefined && (forms.get(next) ?? [next]).some((form) => placesNode(form, kind, nodeMap, within));
}

export function bareSlotOf(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	switch (fromBareInput(node, nodeMap)) {
		case 'value':
			return bareValueSlot(node, nodeMap);
		case 'elements':
			return canonicalSeparatedListField(storageNodeOf(node) as AssembledList);
		case null:
			return undefined;
	}
}

export function directSlotOf(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	const storage = storageNodeOf(node);
	if (!(storage instanceof AbstractAssembledCompound) || storage.configSlots.length < 2 || classifyFactoryShape(node, nodeMap) !== 'config') return undefined;
	if (lexedContentSlot(node) !== undefined || bareInteriorText(node.kind, node) !== undefined) return undefined;
	const form = defaultFormOf(node, nodeMap);
	const pinned = new Set(form === undefined ? [] : pinnedPropertiesOf(form));
	const [slot, ...others] = storage.configSlots.filter((held) => isRequired(held) && !holdsFixedText(held) && !pinned.has(held.propertyName));
	return slot === undefined || others.length > 0 || storage.delimiterSlots?.includes(slot.fieldName ?? slot.name) === true ? undefined : slot;
}

export function bareContentSlot(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return bareSlotOf(node, nodeMap) ?? transparentWrapperContentSlot(node.kind, nodeMap);
}

export function heldContentSlot(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return bareSlotOf(node, nodeMap) === undefined && addsNoText(node.kind, nodeMap) ? bareContentSlot(node, nodeMap) : undefined;
}

function kindsTakenAround(kind: string, nodeMap: NodeMap, entered: ReadonlySet<string> = new Set()): ReadonlySet<string> {
	const node = nodeMap.nodes.get(kind)!;
	return wrapsChildren(node.foldedInto ?? node, nodeMap)
		? kindsTakenAsItem(kind, nodeMap)
		: new Set([...kindsTakenByContent(node, nodeMap, entered), ...(kindsTakenAlone(nodeMap).get(kind) ?? [])]);
}

export function kindsTakenByContent(node: AssembledNode, nodeMap: NodeMap, entered: ReadonlySet<string> = new Set()): ReadonlySet<string> {
	if (storageNodeOf(node).foldsFixedWord === true) return node.bareAccepts ?? NO_KINDS;
	const content = entered.has(node.kind) ? undefined : heldContentSlot(node, nodeMap);
	if (content === undefined) return NO_KINDS;
	const within = new Set([...entered, node.kind]);
	const taken = bareNodeKindsOf(content, nodeMap) ?? soleFormsAt(content, nodeMap).flatMap((form) => [...kindsTakenAround(form, nodeMap, within)]);
	const alone = kindsTakenAlone(nodeMap).get(node.kind);
	return new Set(taken.filter((kind) => alone?.has(kind) !== true));
}

interface ContentOf {
	readonly holds: readonly string[];
	readonly itemWrapper: string | undefined;
	readonly arms: ResolvedArms;
}

const contentByNodeMap: HeldPerNodeMap<string, ContentOf | undefined> = new WeakMap();

function contentOf(kind: string, nodeMap: NodeMap): ContentOf | undefined {
	return heldOrFound(contentByNodeMap, nodeMap, kind, () => contentHeldBy(kind, nodeMap));
}

function contentHeldBy(kind: string, nodeMap: NodeMap): ContentOf | undefined {
	const node = nodeMap.nodes.get(kind);
	const slot = placedSlotOf(kind, nodeMap);
	if (slot === undefined) return undefined;
	const kinds = slotKindNames(slot);
	const itemContent = storageNodeOf(node) instanceof AssembledList && kinds.length === 1 ? transparentWrapperContentSlot(kinds[0]!, nodeMap) : undefined;
	return {
		holds: bareSlotKinds(kind, nodeMap) ?? expandAndDedupeContentTypes(kinds, nodeMap),
		itemWrapper: itemContent === undefined ? undefined : kinds[0],
		arms: armsOf(itemContent ?? slot, nodeMap)
	};
}

function listSlotOf(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	const sole = soleSlotFacts(node, nodeMap);
	return sole?.multiple === true ? sole.slot : undefined;
}

export function bareSlotKinds(kind: string, nodeMap: NodeMap): readonly string[] | undefined {
	const node = nodeMap.nodes.get(kind);
	const slot = node === undefined ? undefined : bareSlotOf(node, nodeMap);
	if (slot === undefined) return undefined;
	const slotKinds =
		node !== undefined && storageNodeOf(node) instanceof AssembledList ? transparentContentKindNames(slotKindNames(slot), nodeMap) : slotKindNames(slot);
	return expandAndDedupeContentTypes(slotKinds, nodeMap);
}

function acceptedBy(kind: string, nodeMap: NodeMap, seen: Set<string>): Set<string> {
	const names = new Set<string>();
	if (seen.has(kind)) return names;
	seen.add(kind);
	const node = nodeMap.nodes.get(kind);
	const slot = node === undefined ? undefined : bareSlotOf(node, nodeMap);
	for (const admitted of bareSlotKinds(kind, nodeMap) ?? []) {
		names.add(admitted);
		const admittedNode = nodeMap.nodes.get(admitted);
		const admittedStorage = admittedNode === undefined ? undefined : storageNodeOf(admittedNode);
		if (admittedStorage instanceof AssembledEnum) for (const member of admittedStorage.resolvedKinds) names.add(member);
		if (storageNodeOf(admittedNode)?.foldsFixedWord === true) continue;
		const held = (slot?.values ?? []).flatMap((value) => (isNodeRef(value) && storageKindOfRef(value.node) === admitted ? [foldedKindOf(value)?.kind ?? admitted] : []));
		for (const member of held.length === 0 ? [admitted] : new Set(held)) for (const inner of acceptedBy(member, nodeMap, seen)) names.add(inner);
	}
	return names;
}

export function bareAcceptClosure(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): Map<string, ReadonlySet<string>> {
	const out = new Map<string, ReadonlySet<string>>();
	for (const [kind, node] of nodeMap.nodes) {
		if (classifyFromEmission(kind, node, { nodeMap, kindEntries }) !== 'emit') continue;
		if (fromBareInput(node, nodeMap) === null) continue;
		out.set(kind, acceptedBy(kind, nodeMap, new Set()));
	}
	return out;
}
