import type { NodeMap } from '../compiler/types.ts';
import { AssembledSupertype, isMultiple, isNamelessCopy, storageNodeOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';
import { armsOf, formsPlacing, itemSlotAt, nodePlacementsAt, placedSlotOf, wordsHeldAt, type ResolvedArms } from '../compiler/model/from.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { onlyNodeKind, wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { classifyFactoryShape } from '../compiler/model/shared.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { quoteKey } from '../util/identifier-shape.ts';
import { storedIdsOf } from './shared.ts';
import { kindDiscriminantExpr, kindDiscriminantExprForId } from './kind-discriminant.ts';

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

export function placedAt(owner: { readonly kind: string }, slot: AssembledNonterminal, value: string, nodeMap: NodeMap, factoryScope = ''): string {
	if (wrapperChainFor(nodeMap, owner.kind, slot.name) !== undefined) return value;
	return isMultiple(slot) ? placedItems(slot, value, nodeMap, factoryScope) : placedIn(slot, value, nodeMap, factoryScope);
}

export function placedIn(slot: AssembledNonterminal, value: string, nodeMap: NodeMap, factoryScope = ''): string {
	const placer = placerAt(slot, nodeMap);
	return placer === undefined ? value : `${factoryScope}${placer}(${value})`;
}

export function placedItems(slot: AssembledNonterminal, items: string, nodeMap: NodeMap, factoryScope = ''): string {
	const placer = placerAt(slot, nodeMap);
	return placer === undefined ? items : `${factoryScope}${EACH}(${items}, ${factoryScope}${placer})`;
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
	const build = node.rawFactoryName;
	const given = classifyFactoryShape(node, nodeMap) === 'config' ? `{ ${quoteKey(content.propertyName)}: ${value} }` : value;
	return `(recordBuilders<{ readonly ${build}: typeof ${build} }>()?.${build} ?? ${build})(${given} as never)`;
}

function placerText(placer: Placer, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], forLists: boolean): string {
	const { leafKinds, branchKinds } = placer.arms;
	const list = forLists ? placer.arms.list : undefined;
	const placements = nodePlacementsAt(placer.slot, nodeMap);
	const byTakers = Map.groupBy(placements, ({ kind, taker, takerWithLeading }) => JSON.stringify([taker, takerWithLeading, formsPlacing(placer.arms, taker, kind, nodeMap)]));
	const built = (taker: string, kinds: readonly string[]): string => {
		const text = placedInText(placer, taker, kinds, nodeMap);
		return taker === list ? `(itemsOf === ${kindDiscriminantExpr(list, nodeMap, kindEntries)} ? value : ${text})` : text;
	};
	const own = storedIdsOf([...leafKinds, ...branchKinds], nodeMap, kindEntries);
	const placed = new Set(own);
	const labels = (ids: readonly number[]): string[] => ids.map((id) => `    case ${kindDiscriminantExprForId(id, kindEntries)}:`);
	const cases = [...byTakers.values()].flatMap((alike) => {
		const { taker, takerWithLeading } = alike[0]!;
		const kinds = alike.map(({ kind }) => kind);
		const ids = storedIdsOf(kinds, nodeMap, kindEntries).filter((id) => !placed.has(id));
		for (const id of ids) placed.add(id);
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
	return new Map(texts.length === 0 ? [] : [[EACH, EACH_TEXT], ...texts]);
}
