import type { StructureRow } from '@semmetree/types';
import type { QueryPlaceInput, QuerySlotInput, UtilsEmitInput } from './inputs/utils.ts';
import type { NodeMap } from '../compiler/types.ts';
import { innerRegions, whitespaceTrivia, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { expandToConcreteParseKinds, type WireRoutes } from './shared.ts';
import { AssembledEnum, AssembledSupertype, isMultiple, spelledReadOf, storageNodeOf, valueParseKindsOf, valueParseLabelsOf, type AssembledNode, type AssembledNonterminal } from '../compiler/model/node-map.ts';
import { storageKeyOf } from '@semmetree/model/node-map';
import { findKindEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { membershipKindsOf } from './membership.ts';
import { chainStepsOf } from '../compiler/model/wrapper-chain.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { grammarTypeMapName } from './engine.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { typeIdentifier, unionType } from './type-expression.ts';
import { nodeSlotNumbers } from './render-module.ts';
import { recordPlacesOf } from './record-construction.ts';
import type { RecordPlace } from './record-layout.ts';
import { EmitCollector, emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { isNamedByParser, layoutTriviaKindIds, namedUnitKindIds, rebuildWrapperKindIds } from './wrap.ts';
import { listedTokens } from './node-projection.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import { keywordPresenceKind, keywordPresenceStorage } from '../compiler/model/field-storage.ts';

export interface EmitClientUtilsConfig extends InnerSideCtx {
	grammar: string;
	kindEntries: readonly KindEnumEntry[];
	triviaKinds?: string[];
	structure?: ReadonlyMap<number, StructureRow>;
}

export function utilsEmitInput(config: EmitClientUtilsConfig): UtilsEmitInput {
	const whitespace = whitespaceTrivia(config.nodeMap);
	return {
		typeMap: grammarTypeMapName(config.grammar),
		trivia: {
			kinds: [...(config.triviaKinds ?? [])].sort(compareOrdinal),
			rebuildWrappers: rebuildWrapperKindIds(config.nodeMap),
			layout: layoutTriviaKindIds(config.nodeMap),
			innerRegions: [...innerRegions(config)],
			namedUnits: namedUnitKindIds(config.nodeMap),
			...(whitespace === undefined ? {} : { whitespace: { run: { source: whitespace.run.source, flags: whitespace.run.flags }, kindIdByText: [...whitespace.kindIdByText] } })
		},
		querySlots: [...querySlotRows(config.nodeMap, config.kindEntries)],
		structure: [...(config.structure ?? new Map())].sort(([a], [b]) => a - b)
	};
}

function placeOf(place: RecordPlace): QueryPlaceInput {
	const { word } = place;
	if ('count' in place) return { word, count: true };
	return 'bit' in place ? { word, bit: place.bit } : { word, run: place.run };
}

const RECORDER_FLAG_KEY = 'is';

export function queryRoutesOf(slot: AssembledNonterminal, nodeMap: NodeMap): WireRoutes {
	const unlabelled = slot.values.filter((value) => value.parseName === undefined);
	return { fields: valueParseLabelsOf(slot), kinds: expandToConcreteParseKinds(valueParseKindsOf({ values: unlabelled }), nodeMap) };
}

function throughOf(holder: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap): Pick<QuerySlotInput, 'through'> {
	const chain = chainStepsOf(holder, slot, nodeMap);
	if (chain.length === 0) return {};
	const steps = chain.map(({ node, slot }): readonly [number, number] => {
		const number = nodeSlotNumbers(node, nodeMap).get(slot.storageName);
		if (node.kindId === undefined || number === undefined) throw new Error(`client-utils: ${node.kind}'s slot ${slot.name} has no number, so a query cannot read through it`);
		return [node.kindId, number];
	});
	const list = [slot, ...chain.map((step) => step.slot)].findIndex(isMultiple);
	return { through: { steps, items: list < 0 ? steps.length : list } };
}

export function heldTypesOf(holder: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly number[] {
	const held = membershipKindsOf(valueParseKindsOf(chainStepsOf(holder, slot, nodeMap).at(-1)?.slot ?? slot), nodeMap);
	const idOf = (kind: string): number => {
		const id = findKindEntry(kindEntries, kind)?.id;
		if (id === undefined) throw new Error(`client-utils: ${kind}, which ${holder.kind}'s slot ${slot.name} holds, has no kind id, so a condition on the slot's items cannot test it`);
		return id;
	};
	return [...new Set(held.map(idOf))].sort((a, b) => a - b);
}

export function namedUnitsAt(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly number[] {
	const held = expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap).flatMap((kind) => {
		const node = nodeMap.nodes.get(kind) ?? nodeMap.nodes.get(findKindEntry(kindEntries, kind)?.kind ?? kind);
		if (node === undefined || !isNamedByParser(node)) return [];
		const storage = storageNodeOf(node);
		if (storage instanceof AssembledEnum) return storage.resolvedKindIds;
		return storage.unit && node.kindId !== undefined ? [node.kindId] : [];
	});
	return [...new Set([...held, ...listedTokens(slot, { kindEntries })])].sort((a, b) => a - b);
}

const withoutHeld = ({ held: _held, named: _named, ...slot }: QuerySlotInput): QuerySlotInput => slot;

const idsOfBoth = (ids: readonly number[] = [], others: readonly number[] = []): readonly number[] => [...new Set([...ids, ...others])].sort((a, b) => a - b);

function holdingBoth(slot: QuerySlotInput, other: QuerySlotInput): QuerySlotInput {
	const held = idsOfBoth(slot.held, other.held);
	const named = idsOfBoth(slot.named, other.named);
	return { ...slot, ...(held.length === 0 ? {} : { held }), ...(named.length === 0 ? {} : { named }) };
}

export function querySlotRows(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ReadonlyMap<number, readonly QuerySlotInput[]> {
	const rows = new Map<number, readonly QuerySlotInput[]>();
	const collector = new EmitCollector('');
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (node.kindId === undefined || node.standsBesideSource === true || nodeStorage.slots.length === 0) continue;
		const kindId = node.kindId;
		collector.guard(() => {
			const numbers = nodeSlotNumbers(node, nodeMap);
			const places = recordPlacesOf(node, nodeMap);
			const row = nodeStorage.slots.map((slot): QuerySlotInput => {
				if (slot.propertyName === RECORDER_FLAG_KEY)
					throw emitShapeFailure({
						code: 'reserved-slot-name',
						ownerKind: node.kind,
						slotName: slot.name,
						message: `${node.kind}'s slot ${slot.name} is read as \`${RECORDER_FLAG_KEY}\`, which a where condition reserves for modifiers`,
						proposal: `name the field something else in the grammar layer: field('<name>', ...)`
					});
				const number = numbers.get(slot.storageName);
				if (number === undefined) throw new Error(`client-utils: ${node.kind}'s slot ${slot.name} has no field in its node, so a query cannot number it`);
				const keyword = keywordPresenceStorage(slot, nodeMap);
				const keywordKind = keyword?.via === 'kindId' ? keyword.kindId : undefined;
				if (keywordKind === undefined && keywordPresenceKind(slot, nodeMap) === 'count')
					throw emitShapeFailure({
						code: 'counted-keyword-without-kind',
						ownerKind: node.kind,
						slotName: slot.name,
						message: `${node.kind}'s slot ${slot.name} repeats ${JSON.stringify(keyword?.text)}, which has no kind id, so a query cannot give its keywords one by one`
					});
				const storageKey = storageKeyOf(slot.storageName);
				const held = keyword === undefined ? heldTypesOf(node, slot, nodeMap, kindEntries) : [];
				const named = namedUnitsAt(slot, nodeMap, kindEntries);
				const spellings = spelledReadOf(slot)?.spellings;
				const place = places?.get(storageKey);
				return {
					accessor: slot.propertyName,
					slot: number,
					...(keyword?.text === undefined ? {} : { keyword: keyword.text }),
					storageKey,
					...(keywordKind === undefined ? {} : { keywordKind }),
					...(hasBlankArm(slot) ? { blank: true as const } : {}),
					...(spellings === undefined ? {} : { spellings }),
					...(held.length === 0 ? {} : { held }),
					...(named.length === 0 ? {} : { named }),
					...(place === undefined ? {} : { place: placeOf(place) }),
					...throughOf(node, slot, nodeMap)
				};
			});
			const claimed = rows.get(kindId);
			if (claimed !== undefined && JSON.stringify(claimed.map(withoutHeld)) !== JSON.stringify(row.map(withoutHeld))) {
				throw new Error(`client-utils: kind id ${kindId} ('${node.kind}') has two slot tables`);
			}
			rows.set(kindId, claimed === undefined ? row : row.map((slot, i) => holdingBoth(slot, claimed[i]!)));
		});
	}
	collector.assertClear();
	return new Map([...rows].sort(([a], [b]) => a - b));
}

export function resolveTriviaTypeNames(triviaKinds: readonly string[], nodeMap: NodeMap): string[] {
	const covered = new Set(
		triviaKinds.flatMap((kind) => {
			const node = nodeMap.nodes.get(kind);
			const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
			return nodeStorage instanceof AssembledSupertype ? nodeStorage.subtypeNames : [];
		})
	);
	const names = triviaKinds.flatMap((kind) => {
		const node = nodeMap.nodes.get(kind);
		return node === undefined || covered.has(kind) ? [] : [node.typeName];
	});
	return [...new Set(names)].sort();
}

export function buildTriviaNodeType(triviaTypeNames: readonly string[]): TypeExpression {
	return triviaTypeNames.length > 0 ? unionType(triviaTypeNames.map((name) => typeIdentifier(name))) : typeIdentifier('AnyUntypedNode');
}
