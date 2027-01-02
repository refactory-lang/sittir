import type { GeneratedIdTables } from '../../dsl/symbol-table.ts';
import type { NodeMap } from '../types.ts';
import { canonicalSeparatedListField, isAuthoredCompound, isNodeRef, storageKindOfValue, storageNodeOf, type AssembledNode, type AssembledNonterminal, type PassFacts, type SlotFactoryFacts, type NodeOrTerminal } from './node-map.ts';
import { buildFactoryMap, type FactoryMapData } from './factory-map.ts';
import { collectPolymorphWires } from './polymorphs.ts';
import { shownAsOf, spelledSeat } from './node-model.ts';
import { seatOf } from './sub-factories.ts';
import { type Seat } from '@semmetree/model/node-model-members';
import { compareOrdinal } from '../../util/ordinal.ts';
import { interiorOf } from './interior.ts';
import { chainReadsAsList } from './held-lists.ts';
import { wrapperChainOfSlot } from './wrapper-chain.ts';
import { reservedWordset } from '../../dsl/symbol-table.ts';
import { layoutTokenKindsOf } from './layout-kinds.ts';
import { admitsOnlyWhitespace, lineEndingsOf } from './line-endings.ts';
import { spellsLineBreak } from './trivia.ts';
import { spelledTriviaTable } from './spelled-trivia.ts';
import { bareAcceptClosure, transparentEnvelopeTextLeaves, kindsRefusingBareNodes } from './from.ts';
import { stampBareRoutes } from './bare-text.ts';
import { collectKindEntries, findKindEntry, hasCatalogEntry } from './kind-discriminant.ts';
import { classifyFromEmission } from './shared.ts';
import type {
	ArmRoutes,
	FlattenedVariantParent,
	FormRoute,
	IrKeyedNode,
	IrPlan
} from './ir-surface.ts';
import { deriveIrSurface, ownerRoutesOf, resolveBuilderPaths } from './ir-surface.ts';

export interface SurfaceFacts {
	readonly builderPath: readonly string[] | undefined;
	readonly builderPathAlternates: readonly (readonly string[])[] | undefined;
}

export interface IrSurface {
	readonly bundles: readonly IrKeyedNode[];
	readonly ownText: readonly IrKeyedNode[];
	readonly flattened: readonly FlattenedVariantParent[];
	readonly armRoutes: ArmRoutes;
	readonly formRoutes: ReadonlyMap<string, readonly FormRoute[]>;
	readonly plan: IrPlan;
	readonly exported: ReadonlySet<string>;
	readonly splicedEnvelopes: ReadonlyMap<AssembledNonterminal, string>;
}

export function exportedIrKeyOf(node: AssembledNode): string | undefined {
	return node.exported ? node.irKey : undefined;
}

function writeOnce(nodeMap: NodeMap, facts: Partial<PassFacts>): void {
	for (const [fact, value] of Object.entries(facts)) {
		const held = Object.getOwnPropertyDescriptor(nodeMap, fact);
		if (held !== undefined && held.get === undefined) throw new Error(`surface: '${nodeMap.name}' already has its surface; the surface is derived once`);
		Object.defineProperty(nodeMap, fact, { value, enumerable: true, writable: false, configurable: false });
	}
}

function relaxedKeywordsOf(nodeMap: NodeMap): Readonly<Record<string, readonly string[]>> {
	const byWord = new Map<string, Set<string>>();
	const add = (word: string, texts: readonly string[]): void => {
		const held = byWord.get(word) ?? new Set<string>();
		for (const text of texts) held.add(text);
		byWord.set(word, held);
	};
	for (const [word, texts] of Object.entries(nodeMap.fixedNameLiterals)) add(word, texts);
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			for (const value of slot.values) {
				const word = value.parseKind?.name ?? value.name;
				if (word !== undefined && value.relaxedKeywords !== undefined) add(word, value.relaxedKeywords);
			}
		}
	}
	return Object.fromEntries([...byWord].sort(([a], [b]) => compareOrdinal(a, b)).map(([word, texts]) => [word, [...texts].sort(compareOrdinal)]));
}

function stampSlotFactoryFacts(nodeMap: NodeMap, { factoryShapes, factorySlots }: FactoryMapData): void {
	const facts = new Map<AssembledNonterminal, SlotFactoryFacts>();
	for (const [kind, node] of nodeMap.nodes) {
		const metas = factorySlots[kind];
		if (metas !== undefined && factoryShapes[kind] === undefined) {
			throw new Error(`surface: '${kind}' has factory slots but no factory shape, so its readers cannot tell it has a factory`);
		}
		for (const slot of storageNodeOf(node).slots) {
			const own = { valueSource: metas?.[slot.name]?.valueSource === true, blank: metas?.[slot.name]?.blank === true, registered: metas?.[slot.name]?.registered === true };
			const held = facts.get(slot);
			facts.set(slot, { valueSource: own.valueSource || held?.valueSource === true, blank: own.blank || held?.blank === true, registered: own.registered || held?.registered === true });
		}
	}
	for (const [slot, own] of facts) slot.stampFactoryFacts(own);
}

type SeatAt = (parent: AssembledNode, slot: AssembledNonterminal, value: NodeOrTerminal) => Seat | undefined;

function stampValueSeats(nodes: Iterable<AssembledNode>, seatAt: SeatAt): void {
	const decided = new Map<NodeOrTerminal, string>();
	for (const node of nodes) {
		if (node.modelType === 'alias') continue;
		for (const slot of node.slots) {
			for (const value of slot.values) {
				if (!isNodeRef(value)) continue;
				const seat = seatAt(node, slot, value);
				const spelled = JSON.stringify(seat ?? null);
				if ((decided.get(value) ?? spelled) !== spelled) {
					throw new Error(`surface: a value of '${node.kind}.${slot.name}' is held under two seats, so one seat cannot be recorded on it`);
				}
				decided.set(value, spelled);
				if (seat !== undefined) value.seat = seat;
			}
		}
	}
}

function elementSeatsOf(node: AssembledNode, seatAt: SeatAt): readonly Seat[] | undefined {
	if (node.modelType !== 'list') return undefined;
	const slot = canonicalSeparatedListField(node);
	const seats = slot.values.flatMap((value) => seatAt(node, slot, value) ?? []);
	return seats.length === 0 ? undefined : seats;
}

export function deriveSurface({ nodeMap, generatedIdTables }: { readonly nodeMap: NodeMap; readonly generatedIdTables: GeneratedIdTables }): void {
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const surface = deriveIrSurface(nodeMap, kindEntries);
	const owners = ownerRoutesOf(nodeMap, surface.flattened, surface.armRoutes, surface.plan);
	const paths = resolveBuilderPaths(nodeMap.name, nodeMap.nodes.values(), owners, surface.exported);
	for (const node of nodeMap.nodes.values()) node.stampSurface({ ...paths.get(node.kind)!, exported: surface.exported.has(node.kind) });
	writeOnce(nodeMap, { irSurface: surface });
	writeOnce(nodeMap, {
		layout: layoutTokenKindsOf(nodeMap),
		spelledTrivia: spelledTriviaTable(nodeMap) ?? null,
		reservedWordsets: Object.fromEntries(Object.keys(nodeMap.reserved ?? {}).map((set) => [set, reservedWordset(nodeMap.reserved, set, kindEntries).words]))
	});
	const factory = buildFactoryMap(nodeMap, kindEntries);
	writeOnce(nodeMap, { polymorphVariants: factory.polymorphVariants, fieldAliasMap: factory.fieldAliasMap });
	const bareAccepts = bareAcceptClosure(nodeMap, kindEntries);
	const shownAs = shownAsOf(Object.fromEntries([...(nodeMap.displayUnions ?? [])].sort(([a], [b]) => compareOrdinal(a, b))), factory.fieldAliasMap, kindEntries);
	const wires = collectPolymorphWires(nodeMap, { silent: true });
	const seatAt = (parent: AssembledNode, slot: AssembledNonterminal, value: NodeOrTerminal): Seat | undefined =>
		spelledSeat(parent.kind, seatOf(parent, slot, value, nodeMap, wires.byKind.get(parent.kind)), wires);
	stampValueSeats(nodeMap.nodes.values(), seatAt);
	for (const [kind, node] of nodeMap.nodes) {
		const interior = interiorOf(node);
		const parts = isAuthoredCompound(node) ? (interior?.slots ?? []) : [];
		node.stampRecordFacts({
			bareAccepts: bareAccepts.get(kind),
			textLeavesThrough: transparentEnvelopeTextLeaves(node, nodeMap),
			interiorPart: parts.length === 1 && parts[0]!.flag !== true ? parts[0]!.name : undefined,
			tokenInterior: interior === undefined ? undefined : { regex: interior.regex, slots: interior.slots },
			factoryShape: factory.factoryShapes[kind],
			coercer: hasCatalogEntry(kindEntries, kind) && classifyFromEmission(kind, node, { nodeMap, kindEntries }) === 'emit' ? node.fromFunctionName : undefined,
			forwardsTo: factory.forwardsTo[kind],
			forwardsArguments: factory.forwardsArguments.has(kind),
			factoryFields: factory.factoryFields[kind],
			shownAs: shownAs.get(kind),
			elementSeats: elementSeatsOf(node, seatAt),
			layout: nodeMap.layout.has(kind),
			anon: findKindEntry(kindEntries, kind)?.anon === true,
			admitsOnlyWhitespace:
				(node.modelType === 'pattern' && node.pattern !== undefined && admitsOnlyWhitespace(node.pattern, lineEndingsOf(nodeMap).whitespace)) ||
				spellsLineBreak(nodeMap, findKindEntry(kindEntries, kind))
		});
	}
	stampSlotFactoryFacts(nodeMap, factory);
	const slots = new Set([...nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots));
	for (const slot of slots) {
		for (const value of slot.values) {
			if (!isNodeRef(value)) continue;
			const name = storageKindOfValue(value);
			if (name !== value.parseKind?.name) value.name = name;
		}
	}
	writeOnce(nodeMap, { relaxedKeywords: relaxedKeywordsOf(nodeMap) });
	const chainSlots: AssembledNonterminal[] = [];
	for (const slot of slots) {
		const chain = wrapperChainOfSlot(nodeMap, slot);
		chainSlots.push(...(chain?.slots ?? []));
		slot.stampChain(chain === undefined ? undefined : { storage: chain.storage, slots: chain.slots.map((inner) => inner.name), ...(chainReadsAsList(nodeMap, chain, slot) ? { list: true as const } : {}) });
	}
	stampBareRoutes(new Set([...slots, ...chainSlots]), nodeMap, kindEntries);
	for (const slot of slots) slot.stampRefusesBare(() => kindsRefusingBareNodes(slot, nodeMap));
}
