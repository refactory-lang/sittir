import type { NodeMap } from '../compiler/types.ts';
import { AssembledSupertype, isMultiple, isNamelessCopy, storageNodeOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';
import { armsOf, itemSlotAt, nodePlacementsAt, placedSlotOf, wordsHeldAt, type SlotArms } from '../compiler/model/from.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { onlyNodeKind, wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { classifyFactoryShape } from '../compiler/model/shared.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { quoteKey } from '../util/identifier-shape.ts';
import { storedIdsOf } from './shared.ts';
import { kindDiscriminantExprForId } from './kind-discriminant.ts';
import { arrayType, functionType, predefinedType, readonlyType, typeIdentifier } from './type-expression.ts';
import type { FunctionItem, TypesEmitInput } from './inputs/types.ts';

export const PLACE_NAMESPACE = 'P';
const EACH = 'each';

interface Placer {
	readonly name: string;
	readonly slot: AssembledNonterminal;
	readonly arms: SlotArms;
}

const placersByNodeMap = new WeakMap<NodeMap, ReadonlyMap<string, Placer>>();

function keyOf(slot: AssembledNonterminal, nodeMap: NodeMap): string {
	const { leafKinds, branchKinds, defaultArm, list, forms } = armsOf(slot, nodeMap);
	return JSON.stringify([leafKinds, branchKinds, defaultArm, list, [...forms], leafKinds.length === 0 && branchKinds.length === 1 ? wordsHeldAt(slot) : []]);
}

function supertypeNameOf(slot: AssembledNonterminal, nodeMap: NodeMap): string | undefined {
	const kind = onlyNodeKind(slot);
	const node = kind === undefined ? undefined : nodeMap.nodes.get(kind);
	return node !== undefined && storageNodeOf(node) instanceof AssembledSupertype && !isNamelessCopy(node) ? node.typeName : undefined;
}

function placersOf(nodeMap: NodeMap): ReadonlyMap<string, Placer> {
	const held = placersByNodeMap.get(nodeMap);
	if (held !== undefined) return held;
	const placers = new Map<string, Placer>();
	const names = new Set<string>();
	let numbered = 0;
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			const key = keyOf(slot, nodeMap);
			if (placers.has(key) || nodePlacementsAt(slot, nodeMap).length === 0) continue;
			const named = `place${supertypeNameOf(slot, nodeMap) ?? ''}`;
			const name = named === 'place' || names.has(named) ? `place${numbered++}` : named;
			names.add(name);
			placers.set(key, { name, slot, arms: armsOf(slot, nodeMap) });
		}
	}
	placersByNodeMap.set(nodeMap, placers);
	return placers;
}

export function placerAt(slot: AssembledNonterminal, nodeMap: NodeMap): string | undefined {
	return placersOf(nodeMap).get(keyOf(slot, nodeMap))?.name;
}

export function placedAt(owner: { readonly kind: string }, slot: AssembledNonterminal, value: string, nodeMap: NodeMap): string {
	if (wrapperChainFor(nodeMap, owner.kind, slot.name) !== undefined) return value;
	return isMultiple(slot) ? placedItems(slot, value, nodeMap) : placedIn(slot, value, nodeMap);
}

export function placedIn(slot: AssembledNonterminal, value: string, nodeMap: NodeMap): string {
	const placer = placerAt(slot, nodeMap);
	return placer === undefined ? value : `${PLACE_NAMESPACE}.${placer}(${value})`;
}

export function placedItems(slot: AssembledNonterminal, items: string, nodeMap: NodeMap): string {
	const placer = placerAt(slot, nodeMap);
	return placer === undefined ? items : `${PLACE_NAMESPACE}.${EACH}(${items}, ${PLACE_NAMESPACE}.${placer})`;
}

function kindsTakenAt(slot: AssembledNonterminal, nodeMap: NodeMap): ReadonlySet<string> {
	const { leafKinds, branchKinds } = armsOf(slot, nodeMap);
	return new Set([...leafKinds, ...branchKinds, ...wordsHeldAt(slot), ...nodePlacementsAt(slot, nodeMap).map(({ kind }) => kind)]);
}

export interface PlacedIds {
	readonly alone: readonly number[];
	readonly items: readonly number[];
}

function idsStoredBy(kinds: readonly string[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly number[] {
	return storedIdsOf(kinds.filter((kind) => (storageNodeOf(nodeMap.nodes.get(kind))?.storage ?? 'kindId') === 'kindId'), nodeMap, kindEntries);
}

export function placedIdsAt(owner: { readonly kind: string }, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): PlacedIds | undefined {
	const chain = wrapperChainFor(nodeMap, owner.kind, slot.name)?.slots ?? [];
	const hoisted = chain.at(-1);
	const held = hoisted ?? slot;
	const items = [slot, ...chain].some(isMultiple) ? held : itemSlotAt(held, nodeMap);
	if (hoisted === undefined && [held, items].every((at) => at === undefined || placerAt(at, nodeMap) === undefined)) return undefined;
	const idsAt = (at: AssembledNonterminal): readonly number[] => idsStoredBy(at === hoisted ? [...kindsTakenAt(at, nodeMap)] : nodePlacementsAt(at, nodeMap).map(({ kind }) => kind), nodeMap, kindEntries);
	return { alone: idsAt(held), items: items === undefined ? [] : idsAt(items) };
}

function placedInText({ slot, arms }: Placer, taker: string, kinds: readonly string[], nodeMap: NodeMap): string {
	const node = nodeMap.nodes.get(taker)!;
	const forms = arms.forms.get(taker) ?? [taker];
	const content = placedSlotOf(forms[0]!, nodeMap);
	if (forms.some((form) => keyOf(placedSlotOf(form, nodeMap)!, nodeMap) !== keyOf(content!, nodeMap))) {
		throw emitShapeFailure({
			code: 'slot-forms-of-one-kind',
			message: `slot '${slot.name}' holds '${taker}' in ${forms.length} forms (${forms.join(', ')}) that take different nodes; a node put into it can go into one`,
			details: { slot: slot.name, kind: taker }
		});
	}
	if (content === undefined || node.rawFactoryName === undefined) throw new Error(`place: '${taker}' takes a node at slot '${slot.name}' but has no builder or no slot for it`);
	const { leafKinds, branchKinds } = armsOf(content, nodeMap);
	const held = new Set([...leafKinds, ...branchKinds, ...wordsHeldAt(content)]);
	const nested = kinds.every((kind) => held.has(kind)) ? undefined : placerAt(content, nodeMap);
	const value = nested === undefined ? 'value' : `${nested}(value)`;
	return classifyFactoryShape(node, nodeMap) === 'config' ? `F.${node.rawFactoryName}({ ${quoteKey(content.propertyName)}: ${value} } as never)` : `F.${node.rawFactoryName}(${value} as never)`;
}

function placerItem(placer: Placer, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): FunctionItem {
	const byTaker = Map.groupBy(nodePlacementsAt(placer.slot, nodeMap), ({ taker }) => taker);
	const own = storedIdsOf([...placer.arms.leafKinds, ...placer.arms.branchKinds], nodeMap, kindEntries);
	const placed = new Set(own);
	const labels = (ids: readonly number[]): string[] => ids.map((id) => `    case ${kindDiscriminantExprForId(id, kindEntries)}:`);
	const cases = [...byTaker].flatMap(([taker, placements]) => {
		const kinds = placements.map(({ kind }) => kind);
		const ids = storedIdsOf(kinds, nodeMap, kindEntries).filter((id) => !placed.has(id));
		for (const id of ids) placed.add(id);
		return ids.length === 0 ? [] : [...labels(ids), `      return ${placedInText(placer, taker, kinds, nodeMap)} as T;`];
	});
	const ownFirst = own.length < placed.size - own.length ? [...labels(own), '      return value;'] : [];
	return {
		kind: 'function',
		name: placer.name,
		writer: 'node placer',
		overloads: [],
		implementation: { typeParameters: [{ name: 'T' }], parameters: [{ name: 'value', type: typeIdentifier('T') }], returnType: typeIdentifier('T') },
		body: ['  switch (typeof value === "number" ? value : (value as { readonly $type?: unknown } | null | undefined)?.$type) {', ...ownFirst, ...cases, '    default:', '      return value;', '  }']
	};
}

const ITEMS = typeIdentifier('A');
const eachItem: FunctionItem = {
	kind: 'function',
	name: EACH,
	writer: 'item placer',
	overloads: [],
	implementation: {
		typeParameters: [{ name: 'A', constraint: readonlyType(arrayType(predefinedType('unknown'))) }],
		parameters: [
			{ name: 'items', type: ITEMS },
			{ name: 'place', type: functionType(predefinedType('unknown'), [{ name: 'item', type: predefinedType('unknown') }]) }
		],
		returnType: ITEMS
	},
	body: [
		'  let placed: unknown[] | undefined;',
		'  for (let i = 0; i < items.length; i++) {',
		'    const item = place(items[i]);',
		'    if (item !== items[i]) (placed ??= [...items])[i] = item;',
		'  }',
		'  return (placed ?? items) as A;'
	]
};

export function placeEmitInput(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypesEmitInput {
	const items = [...placersOf(nodeMap).values()].map((placer) => placerItem(placer, nodeMap, kindEntries));
	return {
		items: [
			{ kind: 'namespaceImport', source: './raw.js', name: 'F', typeOnly: false },
			{ kind: 'import', source: '../kinds.js', typeOnly: false, specifiers: [{ name: 'TSKindId' }] },
			...(items.length === 0 ? [] : [eachItem, ...items])
		]
	};
}
