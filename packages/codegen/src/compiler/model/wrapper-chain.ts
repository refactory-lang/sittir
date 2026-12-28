import type { NodeMap } from '../types.ts';
import type { RenderRule } from '@sittir/model/rule';
import { guaranteesOne, isRepeatedMultiplicity } from '@sittir/model/multiplicity';
import { slotKindNames } from './slot-kinds.ts';
import { CHOICE, PATTERN, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledSupertypeEnvelope,
	AssembledLeaf,
	AssembledLexedPattern,
	AssembledList,
	AssembledPolymorph,
	AssembledPunctuation,
	dedupeValues,
	foldedKindOf,
	isMultiple,
	isNodeRef,
	isNonEmpty,
	isRequired,
	kindsOf,
	slotWrittenAt,
	storageKindOfValue,
	surfaceNodeOf,
	valueParseKindsOf,
	type AssembledNode,
	type OwnedSlotsCtx,
	type SlotCardinality,
	type AssembledNonterminal
} from './node-map.ts';

export interface WrapperChain {
	readonly holder: string;
	readonly slot: string;
	readonly accessor: string;
	readonly wrappers: readonly string[];
	readonly storage: readonly string[];
	readonly slots: readonly AssembledNonterminal[];
}

interface Walk extends OwnedSlotsCtx {
	readonly nodeMap: NodeMap;
	readonly slot: AssembledNonterminal;
	readonly slots: readonly AssembledNonterminal[];
	readonly forms: boolean;
	slotSeen: boolean;
	failed: boolean;
}

function writtenSlotOf(rule: RenderRule, walk: Walk): AssembledNonterminal | undefined {
	return rule.fieldName !== undefined ? walk.slots.find((slot) => slot.fieldName === rule.fieldName) : slotWrittenAt(rule, walk);
}

function isTheSlot(rule: RenderRule, walk: Walk): boolean {
	return writtenSlotOf(rule, walk) === walk.slot && (rule.fieldName !== undefined || walk.slot.fieldName === undefined);
}

function isTrailingSeparator(rule: RenderRule, walk: Walk): boolean {
	const slot = writtenSlotOf(rule, walk);
	return (
		rule.multiplicity === 'optional' &&
		slot?.registeredOption !== undefined &&
		slot.values.every((value) => {
			const kind = storageKindOfValue(value);
			const node = kind === undefined ? undefined : walk.nodeMap.nodes.get(kind);
			return node !== undefined && storageNodeOf(node) instanceof AssembledPunctuation;
		})
	);
}

function visit(rule: RenderRule, certain: boolean, walk: Walk): void {
	if (walk.failed) return;
	if (isTheSlot(rule, walk)) {
		walk.slotSeen = true;
		return;
	}
	const here = certain && guaranteesOne(rule.multiplicity);
	const members = (rule as { readonly members?: readonly RenderRule[] }).members;
	const content = (rule as { readonly content?: RenderRule }).content;
	switch (rule.type) {
		case STRING:
			if (!here) walk.failed = true;
			return;
		case SEQ: {
			let follows = false;
			for (const member of members ?? []) {
				const seen = walk.slotSeen;
				if (!(follows && isTrailingSeparator(member, walk))) visit(member, here, walk);
				follows = !seen && walk.slotSeen;
			}
			return;
		}
		case CHOICE:
			if (walk.forms && (members ?? []).every((member) => member.type === SYMBOL || member.type === STRING)) {
				walk.slotSeen = true;
				return;
			}
			for (const member of members ?? []) visit(member, members?.length === 1 ? here : false, walk);
			return;
		case SYMBOL:
			if (!here || walk.nodeMap.nodes.get(rule.name)?.externalRole === undefined) walk.failed = true;
			return;
		case PATTERN:
			walk.failed = true;
			return;
		default:
			if (content !== undefined) {
				visit(content, here, walk);
				return;
			}
			for (const member of members ?? []) visit(member, here, walk);
	}
}

function realSlots(node: AssembledNode): readonly AssembledNonterminal[] {
	return storageNodeOf(node).slots.filter((slot) => slot.registeredOption === undefined);
}

function holdsOnlyNodes(slot: AssembledNonterminal): boolean {
	return slot.values.length > 0 && slot.values.every(isNodeRef);
}

export function onlyNodeKind(slot: AssembledNonterminal): string | undefined {
	if (!holdsOnlyNodes(slot)) return undefined;
	const kinds = kindsOf(slot);
	return kinds.length === 1 ? kinds[0] : undefined;
}

function displayKindOf(slot: AssembledNonterminal, storage: string): string {
	if (!storage.startsWith('_')) return storage;
	const shown = valueParseKindsOf(slot);
	return shown.length === 1 && shown[0] !== undefined ? shown[0] : storage;
}

function wrapperSlotOf(nodeMap: NodeMap, kind: string): AssembledNonterminal | undefined {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return undefined;
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound)) return undefined;
	if (nodeStorage instanceof AssembledSupertypeEnvelope || nodeStorage instanceof AssembledLexedPattern) return undefined;
	const slots = realSlots(nodeStorage);
	const slot = slots.length === 1 ? slots[0]! : undefined;
	if (slot === undefined || !holdsOnlyNodes(slot)) return undefined;
	if (nodeStorage instanceof AssembledList) return slot;
	const walk: Walk = { nodeMap, owned: nodeMap.slotByRuleId.get(kind), slot, slots: nodeStorage.slots, forms: nodeStorage instanceof AssembledPolymorph, slotSeen: false, failed: false };
	visit(nodeMap.normalizedRules[nodeStorage.kind]!, true, walk);
	return walk.slotSeen && !walk.failed ? slot : undefined;
}

function holdsOnlyLeaf(nodeMap: NodeMap, slot: AssembledNonterminal): boolean {
	const kind = onlyNodeKind(slot);
	return kind !== undefined && storageNodeOf(nodeMap.nodes.get(kind)) instanceof AssembledLeaf;
}

function holdsList(slot: AssembledNonterminal): boolean {
	return slot.values.some((value) => isRepeatedMultiplicity(value.multiplicity));
}

export function canBeEmpty(slot: AssembledNonterminal): boolean {
	return !isRequired(slot) || (holdsList(slot) && !isNonEmpty(slot));
}

export function heldSlotsOf(holder: AssembledNonterminal, inner: AssembledNonterminal, nodeMap: NodeMap): readonly AssembledNonterminal[] {
	const kinds = new Set(holder.values.map((value) => (isNodeRef(value) ? foldedKindOf(value, nodeMap) : undefined)));
	const held = [...kinds].flatMap((kind) => (kind === undefined ? [] : (storageNodeOf(kind).slots.find((slot) => slot.name === inner.name) ?? [])));
	return held.length === 0 || held.length < kinds.size || held.includes(inner) ? [inner] : held;
}

export function heldSlotOf(holder: AssembledNonterminal, inner: AssembledNonterminal, nodeMap: NodeMap): AssembledNonterminal {
	const [first, ...others] = heldSlotsOf(holder, inner, nodeMap);
	return others.length === 0 ? first! : first!.with({ values: dedupeValues([first!, ...others].flatMap((slot) => slot.values)) });
}

export function needsMoreWhenHeld(kind: AssembledNode, holder: AssembledNonterminal, nodeMap: NodeMap): boolean {
	return storageNodeOf(kind).slots.some((slot) => canBeEmpty(slot) && !canBeEmpty(heldSlotOf(holder, slot, nodeMap)));
}

export function chainStepsOf(holder: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap): readonly { readonly node: AssembledNode; readonly slot: AssembledNonterminal }[] {
	const chain = storageNodeOf(surfaceNodeOf(holder)).slots.find(({ name }) => name === slot.name)?.chain;
	return (chain?.storage ?? []).map((kind, hop) => {
		const node = nodeMap.nodes.get(kind)!;
		return { node, slot: storageNodeOf(node).slots.find(({ name }) => name === chain!.slots[hop])! };
	});
}

export function chainHeldBy(nodeMap: NodeMap, chain: WrapperChain, slot: AssembledNonterminal): WrapperChain {
	const slots: AssembledNonterminal[] = [];
	for (const inner of chain.slots) slots.push(heldSlotOf(slots[slots.length - 1] ?? slot, inner, nodeMap));
	return { ...chain, slots };
}

export function heldListItems(nodeMap: NodeMap, chain: WrapperChain): { readonly list: AssembledNode; readonly itemSlot: AssembledNonterminal } | undefined {
	const last = chain.slots[chain.slots.length - 1];
	if (last === undefined || isMultiple(last) || slotKindNames(last).length !== 1) return undefined;
	const list = nodeMap.nodes.get(slotKindNames(last)[0] ?? '');
	const listStorage = list === undefined ? undefined : storageNodeOf(list);
	const itemSlot = listStorage instanceof AssembledList ? listStorage.slots.find((slot) => isMultiple(slot)) : undefined;
	return itemSlot === undefined ? undefined : { list: list!, itemSlot: heldSlotOf(last, itemSlot, nodeMap) };
}

export function readThroughSlots(nodeMap: NodeMap, chain: WrapperChain, slot: AssembledNonterminal): readonly AssembledNonterminal[] {
	const held = chainHeldBy(nodeMap, chain, slot);
	const items = heldListItems(nodeMap, chain) === undefined ? undefined : heldListItems(nodeMap, held);
	return [slot, ...held.slots, ...(items === undefined ? [] : [items.itemSlot])];
}

export function wrapperChainOf(nodeMap: NodeMap, holder: AssembledNode, slot: AssembledNonterminal): WrapperChain | undefined {
	if (holder.kind.startsWith('_') || holder.foldedInto !== undefined) return undefined;
	const wrappers: string[] = [];
	const storage: string[] = [];
	const slots: AssembledNonterminal[] = [];
	let current = slot;
	let empty = false;
	for (;;) {
		const kind = onlyNodeKind(current);
		if (kind === undefined || wrappers.includes(kind)) break;
		const display = displayKindOf(current, kind);
		if (display.startsWith('_')) break;
		const inner = wrapperSlotOf(nodeMap, kind);
		if (inner === undefined || (holdsList(current) && holdsList(inner))) break;
		if (!(storageNodeOf(nodeMap.nodes.get(kind)) instanceof AssembledList) && holdsOnlyLeaf(nodeMap, inner)) break;
		wrappers.push(display);
		storage.push(kind);
		slots.push(inner);
		empty = empty || canBeEmpty(inner);
		current = inner;
	}
	if (wrappers.length === 0) return undefined;
	if (empty && !isRequired(slot)) return undefined;
	return chainHeldBy(nodeMap, { holder: holder.kind, slot: slot.name, accessor: slot.propertyName, wrappers, storage, slots }, slot);
}

function heldChainsOf(nodeMap: NodeMap): readonly (readonly [AssembledNonterminal, WrapperChain])[] {
	const out: (readonly [AssembledNonterminal, WrapperChain])[] = [];
	for (const node of nodeMap.nodes.values()) {
		if (!(storageNodeOf(node) instanceof AbstractAssembledCompound)) continue;
		for (const slot of realSlots(node)) {
			const chain = wrapperChainOf(nodeMap, node, slot);
			if (chain !== undefined) out.push([slot, chain]);
		}
	}
	return out;
}

export function wrapperChainsOf(nodeMap: NodeMap): readonly WrapperChain[] {
	return heldChainsOf(nodeMap).map(([, chain]) => chain);
}

interface ChainTables {
	readonly byHolder: ReadonlyMap<string, WrapperChain>;
	readonly bySlot: ReadonlyMap<AssembledNonterminal, WrapperChain>;
}

const tables = new WeakMap<NodeMap, ChainTables>();

function chainTablesOf(nodeMap: NodeMap): ChainTables {
	let table = tables.get(nodeMap);
	if (table === undefined) {
		const byHolder = new Map<string, WrapperChain>();
		const bySlot = new Map<AssembledNonterminal, WrapperChain>();
		for (const [slot, chain] of heldChainsOf(nodeMap)) {
			byHolder.set(`${chain.holder}.${chain.slot}`, chain);
			bySlot.set(slot, chain);
		}
		table = { byHolder, bySlot };
		tables.set(nodeMap, table);
	}
	return table;
}

export function wrapperChainFor(nodeMap: NodeMap, holder: string, slotName: string): WrapperChain | undefined {
	return chainTablesOf(nodeMap).byHolder.get(`${holder}.${slotName}`);
}

export function wrapperChainOfSlot(nodeMap: NodeMap, slot: AssembledNonterminal): WrapperChain | undefined {
	return chainTablesOf(nodeMap).bySlot.get(slot);
}

export function isListHop(nodeMap: NodeMap, chain: WrapperChain, hop: number): boolean {
	return storageNodeOf(nodeMap.nodes.get(chain.storage[hop]!)) instanceof AssembledList || isMultiple(chain.slots[hop]!);
}

export function wholeHops(chain: WrapperChain, nodeMap: NodeMap, from = 0): readonly number[] {
	const list = chain.storage.findIndex((_, hop) => hop >= from && isListHop(nodeMap, chain, hop));
	return chain.storage.flatMap((_, hop) => (hop > from && (list < 0 || hop <= list) ? [hop] : []));
}

export function chainWrapExpr(chain: WrapperChain, nodeMap: NodeMap, factoryScope = '', holderOptional = false, from = 0, given: (value: string, items: boolean) => string = (value) => value): string {
	const builder = (kind: string): string => `${factoryScope}${nodeMap.nodes.get(kind)!.rawFactoryName}`;
	const kindId = (hop: number): string => `TSKindId.${nodeMap.nodes.get(chain.storage[hop]!)!.typeName}`;
	const rest = chain.storage.some((_, hop) => hop >= from && isListHop(nodeMap, chain, hop));
	const givenWhole = new Set(wholeHops(chain, nodeMap, from));
	const wrapped = (from: number, seed: string, listed: boolean): string => {
		let expr = seed;
		let list = listed;
		for (let hop = chain.storage.length - 1; hop >= from; hop--) {
			const make = builder(chain.storage[hop]!);
			if (isListHop(nodeMap, chain, hop)) {
				expr = `(${make} as unknown as (...items: never[]) => never)(...(${expr} as never[]))`;
				list = false;
			} else {
				expr = list ? `${expr}.map((item) => wrapHoisted(item, ${make}, ${kindId(hop)}))` : `${make}(${expr})`;
			}
			if (givenWhole.has(hop)) expr = `(isNodeOfKind(v, ${kindId(hop)}) ? (v as never) : ${expr})`;
		}
		return expr;
	};
	const filled = wrapped(from, given('v', rest), rest);
	const arrow = (body: string): string => `(v: ${rest ? 'readonly never[]' : 'never'}) => ${body}`;
	if (!rest || from > 0) return arrow(filled);
	if (holderOptional) return arrow(`v.length === 0 ? undefined : ${filled}`);
	const optional = chain.slots.findIndex((slot) => !isRequired(slot));
	if (optional < 0) return arrow(filled);
	const emptied = chain.storage.slice(0, optional).reduceRight((expr, kind) => `${builder(kind)}(${expr})`, `${builder(chain.storage[optional]!)}()`);
	return arrow(`v.length === 0 ? ${emptied} : ${filled}`);
}

export function alwaysHeld(chain: WrapperChain, slot: AssembledNonterminal): boolean {
	return isRequired(slot) && chain.slots.every(isRequired);
}

export function hoistedCardinality(chain: WrapperChain, slot: AssembledNonterminal, nodeMap: NodeMap): SlotCardinality {
	const multiple = isMultiple(slot) || chain.storage.some((_, hop) => isListHop(nodeMap, chain, hop));
	const last = chain.slots[chain.slots.length - 1]!;
	const required = alwaysHeld(chain, slot);
	return { required, multiple, nonEmpty: required && isNonEmpty(isMultiple(slot) ? slot : last) };
}
