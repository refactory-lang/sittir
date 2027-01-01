import type { NodeMap } from '../compiler/types.ts';
import { AssembledSupertype, isMultiple, isNamelessCopy, storageNodeOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';
import { armsOf, formsPlacing, itemSlotAt, nodePlacementsAt, placedSlotOf, wordsHeldAt, type ResolvedArms } from '../compiler/model/from.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { nameTextOf } from '../compiler/model/name-text.ts';
import { onlyNodeKind, wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { classifyFactoryShape } from '../compiler/model/shared.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { quoteKey } from '../util/identifier-shape.ts';
import { storedIdsOf } from './shared.ts';
import { findKindEntryForLiteral, kindDiscriminantExpr, kindDiscriminantExprForId, kindIdRef } from './kind-discriminant.ts';

const EACH = 'placeEach';

interface Placer {
	readonly name: string;
	readonly slot: AssembledNonterminal;
	readonly arms: ResolvedArms;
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
	const names = new Set<string>([EACH]);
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
	return placer === undefined ? value : `${placer}(${value})`;
}

export function placedItems(slot: AssembledNonterminal, items: string, nodeMap: NodeMap): string {
	const placer = placerAt(slot, nodeMap);
	return placer === undefined ? items : `${EACH}(${items}, ${placer})`;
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
	const forms = formsPlacing(arms, taker, kinds[0]!, nodeMap);
	const [text, ...others] = new Set(forms.map((form) => placedInFormText(slot, taker, form, kinds, nodeMap)));
	if (others.length > 0) {
		throw emitShapeFailure({
			code: 'slot-forms-of-one-kind',
			message: `slot '${slot.name}' holds '${taker}' in ${forms.length} forms (${forms.join(', ')}) that each take ${kinds.join(', ')} in their own way; a node put into it can go into one`,
			details: { slot: slot.name, kind: taker }
		});
	}
	return text!;
}

function placedInFormText(slot: AssembledNonterminal, taker: string, form: string, kinds: readonly string[], nodeMap: NodeMap): string {
	const node = nodeMap.nodes.get(taker)!;
	const content = placedSlotOf(form, nodeMap);
	if (content === undefined || node.rawFactoryName === undefined) throw new Error(`place: '${taker}' takes a node at slot '${slot.name}' but has no builder or no slot for it`);
	const { leafKinds, branchKinds } = armsOf(content, nodeMap);
	const held = new Set([...leafKinds, ...branchKinds, ...wordsHeldAt(content)]);
	const nested = kinds.every((kind) => held.has(kind)) ? undefined : placerAt(content, nodeMap);
	const value = nested === undefined ? 'value' : `${nested}(value)`;
	const given = classifyFactoryShape(node, nodeMap) === 'config' ? `{ ${quoteKey(content.propertyName)}: ${value} }` : value;
	return `${node.rawFactoryName}(${given} as never)`;
}

const renamerOf = (from: string, to: string, nodeMap: NodeMap): string => `name${nodeMap.nodes.get(from)!.typeName}As${nodeMap.nodes.get(to)!.typeName}`;

function renamerText(from: string, to: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const [given, taken] = [nodeMap.nodes.get(from)!, nodeMap.nodes.get(to)!].map((node) => nameTextOf(node, nodeMap)!);
	const { qualifier, name, mark, markSlot } = taken!;
	const read = ({ propertyName }: AssembledNonterminal): string => `(typeof name.${propertyName} === 'function' ? name.${propertyName}() : name.${propertyName})`;
	const marked = markSlot === undefined ? undefined : findKindEntryForLiteral(kindEntries, mark);
	if (markSlot !== undefined && marked === undefined) throw new Error(`place: '${mark}' stands between the parts of '${to}' and has no kind id for its slot '${markSlot.name}'`);
	const parts = [
		`${quoteKey(qualifier.propertyName)}: ${placedIn(qualifier, read(given!.qualifier), nodeMap)}`,
		...(marked === undefined ? [] : [`${quoteKey(markSlot!.propertyName)}: ${kindIdRef(marked)}`]),
		`${quoteKey(name.propertyName)}: ${placedIn(name, read(given!.name), nodeMap)}`
	];
	const type = [given!.qualifier, given!.name].map((slot) => `readonly ${slot.propertyName}: unknown`).join('; ');
	return [
		`function ${renamerOf(from, to, nodeMap)}(value: unknown): unknown {`,
		`  const name = value as { ${type} };`,
		`  return withSidesOf(${nodeMap.nodes.get(to)!.rawFactoryName!}({ ${parts.join(', ')} } as never), name);`,
		'}'
	].join('\n');
}

function placerText(placer: Placer, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], forLists: boolean): string {
	const { leafKinds, branchKinds } = placer.arms;
	const list = forLists ? placer.arms.list : undefined;
	const placements = nodePlacementsAt(placer.slot, nodeMap);
	const byTakers = Map.groupBy(placements, ({ kind, taker, takerWithLeading, renames }) => JSON.stringify(renames === true ? [taker, kind] : [taker, takerWithLeading, formsPlacing(placer.arms, taker, kind, nodeMap)]));
	const built = (taker: string, kinds: readonly string[]): string => {
		const text = placedInText(placer, taker, kinds, nodeMap);
		return taker === list ? `(itemsOf === ${kindDiscriminantExpr(list, nodeMap, kindEntries)} ? value : ${text})` : text;
	};
	const own = storedIdsOf([...leafKinds, ...branchKinds], nodeMap, kindEntries);
	const placed = new Set(own);
	const labels = (ids: readonly number[]): string[] => ids.map((id) => `    case ${kindDiscriminantExprForId(id, kindEntries)}:`);
	const cases = [...byTakers.values()].flatMap((alike) => {
		const { taker, takerWithLeading, renames } = alike[0]!;
		const kinds = alike.map(({ kind }) => kind);
		const ids = storedIdsOf(kinds, nodeMap, kindEntries).filter((id) => !placed.has(id));
		for (const id of ids) placed.add(id);
		if (renames === true) return ids.length === 0 ? [] : [...labels(ids), `      return ${renamerOf(kinds[0]!, taker, nodeMap)}(value) as T;`];
		const text = takerWithLeading === undefined ? built(taker, kinds) : `(hasLeading(value) ? ${built(takerWithLeading, kinds)} : ${built(taker, kinds)})`;
		return ids.length === 0 ? [] : [...labels(ids), `      return ${text} as T;`];
	});
	const ownFirst = own.length < placed.size - own.length ? [...labels(own), '      return value;'] : [];
	return [
		`export function ${placer.name}<T>(value: T${list === undefined ? '' : ', itemsOf?: number'}): T {`,
		'  switch (typeof value === "number" ? value : (value as { readonly $type?: unknown } | null | undefined)?.$type) {',
		...ownFirst,
		...cases,
		'    default:',
		'      return value;',
		'  }',
		'}'
	].join('\n');
}

const EACH_TEXT = [
	`export function ${EACH}<A extends readonly unknown[]>(items: A, place: (item: unknown) => unknown): A {`,
	'  let placed: unknown[] | undefined;',
	'  for (let i = 0; i < items.length; i++) {',
	'    const item = place(items[i]);',
	'    if (item !== items[i]) (placed ??= [...items])[i] = item;',
	'  }',
	'  return (placed ?? items) as A;',
	'}'
].join('\n');

export function placerTexts(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], ofLists: ReadonlySet<string> = new Set()): ReadonlyMap<string, string> {
	const texts = [...placersOf(nodeMap).values()].map((placer) => [placer.name, placerText(placer, nodeMap, kindEntries, ofLists.has(placer.name))] as const);
	const renamed = [...placersOf(nodeMap).values()].flatMap(({ slot }) => nodePlacementsAt(slot, nodeMap).filter(({ renames }) => renames === true));
	const renamers = new Map(renamed.map(({ kind, taker }) => [renamerOf(kind, taker, nodeMap), renamerText(kind, taker, nodeMap, kindEntries)]));
	return new Map(texts.length === 0 ? [] : [[EACH, EACH_TEXT], ...renamers, ...texts]);
}
