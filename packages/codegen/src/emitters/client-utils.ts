import { regexLiteral } from '../compiler/model/leaf-pattern.ts';
import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { QuerySlotEntry, StructureRow } from '@sittir/types';
import type { NodeMap } from '../compiler/types.ts';
import { innerRegions, whitespaceTrivia, type InnerSideCtx, type WhitespaceTrivia } from '../compiler/model/trivia.ts';
import { expandToConcreteParseKinds, type WireRoutes } from './shared.ts';
import { AssembledSupertype, spelledReadOf, storageNodeOf, valueParseKindsOf, valueParseLabelsOf, type AssembledNonterminal } from '../compiler/model/node-map.ts';
import { storageKeyOf } from '@sittir/model/node-map';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { grammarTypeMapName } from './engine.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { typeIdentifier, unionType } from './type-expression.ts';
import { nodeSlotNumbers } from './render-module.ts';
import { EmitCollector, emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { layoutTriviaKindIds, listKindIds, namedUnitKindIds, rebuildWrapperKindIds } from './wrap.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import { keywordPresenceStorage } from '../compiler/model/field-storage.ts';

export interface EmitClientUtilsConfig extends InnerSideCtx {
	grammar: string;
	triviaKinds?: string[];
	structure?: ReadonlyMap<number, StructureRow>;
}

export function emitClientUtils(config: EmitClientUtilsConfig): string {
	const map = grammarTypeMapName(config.grammar);
	return [
		GENERATED_HEADER,
		'',
		"import type { AnyUntypedNode, QuerySlots, StructureTable, TriviaFacts } from '@sittir/types';",
		"import { bindRuntime } from '@sittir/common/utils';",
		`import { KIND_NAMES, type ${map} } from './types.js';`,
		"import { INNER_SITES } from './consts.js';",
		"import type { TSKindId } from './kinds.js';",
		'',
		...emitTriviaFacts(
			whitespaceTrivia(config.nodeMap),
			config.triviaKinds ?? [],
			rebuildWrapperKindIds(config.nodeMap),
			listKindIds(config.nodeMap),
			layoutTriviaKindIds(config.nodeMap),
			innerRegions(config),
			namedUnitKindIds(config.nodeMap)
		),
		'',
		...emitQuerySlots(querySlotRows(config.nodeMap)),
		'',
		...emitStructure(config.structure ?? new Map()),
		'',
		`export const { isNode } = bindRuntime<${map}>();`,
		''
	].join('\n');
}

function emitTriviaFacts(
	whitespace: WhitespaceTrivia | undefined,
	triviaKinds: readonly string[],
	rebuildWrappers: readonly number[],
	listKinds: readonly number[],
	layoutKinds: readonly number[],
	regions: ReadonlyMap<number, readonly string[]>,
	namedUnits: readonly number[]
): string[] {
	const facts = [
		"    kindName: (type: AnyUntypedNode['$type']) => (typeof type === 'number' ? KIND_NAMES.get(type) : type)",
		`    kinds: new Set<string>(${asciiJson([...triviaKinds].sort(compareOrdinal))})`,
		'    innerKinds: INNER_SITES',
		`    rebuildWrappers: new Set<number>(${asciiJson(rebuildWrappers)})`,
		`    listKinds: new Set<number>(${asciiJson(listKinds)})`,
		`    layout: new Set<number>(${asciiJson(layoutKinds)})`,
		`    innerRegions: new Map<number, readonly string[]>(${asciiJson([...regions])})`,
		`    namedUnits: new Set<number>(${asciiJson(namedUnits)})`,
		...(whitespace === undefined
			? []
			: [
					`    whitespace: Object.freeze({ run: ${regexLiteral(whitespace.run)}, kindIdByText: Object.freeze(${asciiJson(Object.fromEntries(whitespace.kindIdByText))}) })`
				])
	];
	return ['export const triviaFacts = Object.freeze({', facts.join(',\n'), '} satisfies TriviaFacts<TSKindId>);'];
}

const RECORDER_FLAG_KEY = 'is';

export function queryRoutesOf(slot: AssembledNonterminal, nodeMap: NodeMap): WireRoutes {
	const unlabelled = slot.values.filter((value) => value.parseName === undefined);
	return { fields: valueParseLabelsOf(slot), kinds: expandToConcreteParseKinds(valueParseKindsOf({ values: unlabelled }), nodeMap) };
}

export function querySlotRows(nodeMap: NodeMap): ReadonlyMap<number, readonly QuerySlotEntry[]> {
	const rows = new Map<number, readonly QuerySlotEntry[]>();
	const collector = new EmitCollector('');
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (node.kindId === undefined || nodeStorage.slots.length === 0) continue;
		const kindId = node.kindId;
		collector.guard(() => {
			const numbers = nodeSlotNumbers(node, nodeMap);
			const row = nodeStorage.slots.map((slot): QuerySlotEntry => {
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
				const storageKey = storageKeyOf(slot.storageName);
				const spellings = spelledReadOf(slot)?.spellings;
				if (spellings !== undefined) return [slot.propertyName, number, keyword?.text, storageKey, keywordKind, hasBlankArm(slot) ? true : undefined, spellings];
				if (hasBlankArm(slot)) return [slot.propertyName, number, keyword?.text, storageKey, keywordKind, true];
				return keywordKind === undefined
					? [slot.propertyName, number, keyword?.text, storageKey]
					: [slot.propertyName, number, keyword?.text, storageKey, keywordKind];
			});
			const claimed = rows.get(kindId);
			if (claimed !== undefined && JSON.stringify(claimed) !== JSON.stringify(row)) {
				throw new Error(`client-utils: kind id ${kindId} ('${node.kind}') has two slot tables`);
			}
			rows.set(kindId, row);
		});
	}
	collector.assertClear();
	return new Map([...rows].sort(([a], [b]) => a - b));
}

function emitStructure(structure: ReadonlyMap<number, StructureRow>): string[] {
	const entries = [...structure].sort(([a], [b]) => a - b).map(([kindId, row]) => `    ${kindId}: ${asciiJson(row)}`);
	return ['export const structure: StructureTable = Object.freeze({', entries.join(',\n'), '});'];
}

function emitQuerySlots(rows: ReadonlyMap<number, readonly QuerySlotEntry[]>): string[] {
	const entries = [...rows].map(([kindId, row]) => `    ${kindId}: [${row.map((entry) => `[${entry.map((part) => (part === undefined ? 'undefined' : asciiJson(part))).join(', ')}]`).join(', ')}]`);
	return ['export const querySlots: QuerySlots = Object.freeze({', entries.join(',\n'), '});'];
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
