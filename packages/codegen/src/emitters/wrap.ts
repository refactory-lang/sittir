import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { continuationTriviaKinds, depthTriviaKinds, emptyForms, layoutTriviaKinds, triviaKinds, whitespaceTriviaKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import type { AssembledAlias, AuthoredCompound } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { AbstractAssembledCompound, AssembledList, AssembledNonterminal, isAuthoredCompound, isNodeRef, spelledReadOf, storageKindOfRef, storageNodeOf, storesNodes } from '../compiler/model/node-map.ts';
import { envelopeListOf, envelopesOverList } from './node-projection.ts';
import type { AssembledNode } from '../compiler/model/node-map.ts';
import { storedTextKinds } from './built-from-text.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { withHoists, groupSeatMembers, groupSeatReaders, LIST_SURFACE_LINES, LIST_SYMBOL_LINES, ROOT_ERRORS_LINE, ROOT_SAVE_LINE, ROUTE_LINE, triviaInnerImports, triviaPositionsOf, listReadLines, listReadPostlude, listSelfViewParts, nodeMemberParts, ownerViewParts, receivedMembers, seatedSetters, triviaSides, type HeldLocal, type SetterEntry, type TriviaPositions } from './node-members.ts';
import { DELIMITER_IMPORT, collectAliasTargetToSourceMap, isMultiple, finalSeatOf, slotListTypeOf, isRequired, classifyWrapEmission, canonicalSeparatedListField, reportSkippedParserSymbol, aliasEnvelopesOf, aliasEnvelopeIds, pruneUnusedImports, blankFromInput, blankArmImports, blankForRead, spelledReadExpr, spelledReadImports } from './shared.ts';
import { isSlotBearingCompound } from '../compiler/model/shared.ts';
import { formDefinedProperties } from '../compiler/model/refine-forms.ts';
import { chainReadsAsList, wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { setAcrossArms, itemsOptionsOf, leadingOptionsSet, type GivenOption, armRequiredSlot, builtTypeSurfaceOf, chainItemsAt, anyShapes, clearedSlotEntries, hasShapes, chainItemsHop, delimitedCheck, delimitedSpecName, fieldElementType, listOptionKeys, listSelfViewPlan, loneItemDelimiter, objectMembersOf, seatPlanOf, separatedListSurface, slotStorageCoercion, splicedEnvelopeAdmission, splicedEnvelopeType, storageCallExpr, storedSlotType, type GroupSeatHint, type ListViewPlan, type SeatPlan } from './factories.ts';
import { coOptionalBranchOfNode } from '../compiler/model/factories.ts';
import { errorKindEntry, kindEnumEntryOf, kindIdRef } from './kind-discriminant.ts';
import { collectKindEntries, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { CodegenEmitter } from './emitter.ts';
import { recordPlacesOf, recordVerbatimPlaceOf } from './record-construction.ts';
import type { RecordPlace } from './record-layout.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';

export function listKindIds(nodeMap: NodeMap): number[] {
	return [...nodeMap.nodes.values()].flatMap((node) => (storageNodeOf(node) instanceof AssembledList && node.kindId !== undefined ? [node.kindId] : [])).sort((a, b) => a - b);
}

function unitKindIdsWhere(nodeMap: NodeMap, keep: (node: AssembledNode) => boolean): number[] {
	return [...nodeMap.nodes.values()]
		.flatMap((node) => (storageNodeOf(node).unit && node.kindId !== undefined && keep(node) ? [node.kindId] : []))
		.sort((a, b) => a - b);
}

export function unitKindIds(nodeMap: NodeMap): number[] {
	return unitKindIdsWhere(nodeMap, () => true);
}

export function namedUnitKindIds(nodeMap: NodeMap): number[] {
	return unitKindIdsWhere(nodeMap, (node) => node.kindEntry?.anon !== true && node.kindEntry?.hidden !== true);
}

export function layoutMemberKindIds(nodeMap: NodeMap): number[] {
	return kindIdsOf(nodeMap, continuationTriviaKinds(nodeMap));
}

export function layoutTriviaKindIds(nodeMap: NodeMap): number[] {
	return kindIdsOf(nodeMap, layoutTriviaKinds(nodeMap));
}

function kindIdsOf(nodeMap: NodeMap, kinds: readonly string[]): number[] {
	return kinds
		.flatMap((kind) => {
			const id = nodeMap.nodes.get(kind)?.kindId;
			return id === undefined ? [] : [id];
		})
		.sort((a, b) => a - b);
}

export function rootKindIds(nodeMap: NodeMap): number[] {
	return [...nodeMap.nodes.values()].flatMap((node) => (node.grammarRoot === true && node.kindId !== undefined ? [node.kindId] : [])).sort((a, b) => a - b);
}

function seatedCompounds(nodeMap: NodeMap): (AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>)[] {
	return [...nodeMap.nodes.values()].flatMap((node) => (storageNodeOf(node) instanceof AbstractAssembledCompound && node.seated && node.kindId !== undefined ? [node as AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>] : []));
}

export function elementWrapperKindIds(nodeMap: NodeMap): number[] {
	const wrappers = [...nodeMap.nodes.values()].flatMap((list) => {
		const listStorage = storageNodeOf(list);
		return listStorage instanceof AssembledList && list.kindId !== undefined
			? listStorage.slots.filter(isMultiple).flatMap((slot) =>
					slot.values.flatMap((value) => {
						const element = isNodeRef(value) ? nodeMap.nodes.get(storageKindOfRef(value.node)) : undefined;
						return element !== undefined && storageNodeOf(element) instanceof AbstractAssembledCompound && element.seated && element.kindId !== undefined ? [element.kindId] : [];
					})
				)
			: [];
	});
	return [...new Set(wrappers)].sort((a, b) => a - b);
}

export function rebuildWrapperKindIds(nodeMap: NodeMap): number[] {
	return [...new Set([...aliasEnvelopeIds(aliasEnvelopesOf(nodeMap)), ...seatedCompounds(nodeMap).map((node) => node.kindId!)])].sort((a, b) => a - b);
}

interface SlotModel {
	readonly name: string;
	readonly propertyName: string;
	readonly storageKey: string;
	readonly arity: 'one' | 'many';
}

export interface EmitWrapConfig extends InnerSideCtx {
	grammar: string;
	generatedIdTables: GeneratedIdTables;
	inlineKinds?: readonly string[];
	synthesizedKinds?: ReadonlySet<string>;
	rootKind?: string;
}

function declaredParsedType(node: Pick<AssembledNode, 'typeName' | 'kindEntry'>): string | undefined {
	return node.kindEntry !== undefined ? `T.${node.typeName}.Parsed` : undefined;
}

function castToParsed(expression: string, parsedType: string | undefined): string {
	return parsedType === undefined ? expression : `${expression} as unknown as ${parsedType}`;
}

function returnAnnotation(parsedType: string | undefined): string {
	return parsedType === undefined ? '' : `: ${parsedType}`;
}

function renameUnusedTreeParam(source: string): string {
	const header = source.match(/^export function wrap\w+\(data: .*, tree: TreeHandle\)(?:: [^\n{]+)? \{$/m)?.[0];
	if (header === undefined) return source;
	if (/\btree\b/.test(source.replace(header, ''))) return source;
	return source.replace(header, header.replace(', tree: TreeHandle)', ', _tree: TreeHandle)'));
}

function typeStampLines(node: Pick<AssembledNode, 'kindEntry'>, kindEntries: readonly KindEnumEntry[]): string[] {
	return node.kindEntry === undefined ? [] : [`    $type: ${kindIdRef(kindEnumEntryOf(node.kindEntry, kindEntries))} as const,`];
}

export namespace wrap {
	export function branch(
		output: string[],
		node: AuthoredCompound | AssembledAlias<AuthoredCompound>,
		kindEntries: readonly KindEnumEntry[],
		ctx: InnerSideCtx
	): void {
		const { nodeMap } = ctx;
		if (!node.rawFactoryName) return;
		output.push(renameUnusedTreeParam(emitFieldCarryingWrap(node, kindEntries, ctx)), ...objectNativeReaders(node, kindEntries, nodeMap));
	}

	export function separatedList(
		output: string[],
		node: AssembledList | AssembledAlias<AssembledList>,
		kindEntries: readonly KindEnumEntry[],
		ctx: InnerSideCtx
	): void {
		const { nodeMap } = ctx;
		const result = emitSeparatedListWrap(node, kindEntries, ctx);
		if (result !== undefined) output.push(renameUnusedTreeParam(result), ...objectNativeReaders(node, kindEntries, nodeMap));
	}

	export function view(
		output: string[],
		node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>,
		kindEntries: readonly KindEnumEntry[],
		ctx: InnerSideCtx,
		shared: HandleShared
	): boolean {
		const { nodeMap } = ctx;
		if (!node.rawFactoryName) return false;
		if (node.modelType === 'supertypeEnvelope') {
			const list = envelopeListOf(node, nodeMap);
			if (list === undefined) return viewPlaces(output, node, kindEntries, ctx, shared);
			output.push(emitEnvelopeOverListHandle(node, list, kindEntries));
			return true;
		}
		return viewPlaces(output, node, kindEntries, ctx, shared);
	}
}

function viewPlaces(
	output: string[],
	node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
	shared: HandleShared
): boolean {
	const { nodeMap } = ctx;
	const places = recordPlacesOf(node, nodeMap);
	if (places === undefined) return false;
	output.push(emitRecordHandle(node, kindEntries, ctx, places, shared));
	return true;
}

function emitEnvelopeOverListHandle(envelope: AuthoredCompound, list: AssembledNode, kindEntries: readonly KindEnumEntry[]): string {
	if (list.kindEntry === undefined) throw new Error(`emitWrap: the list '${list.kind}' under the envelope '${envelope.kind}' has no catalog entry`);
	const entry = kindEnumEntryOf(list.kindEntry, kindEntries);
	const parsed = declaredParsedType(envelope);
	return [
		`function view${envelope.typeName}(data: RecordPosition, tree: TreeHandle)${returnAnnotation(parsed)} {`,
		`  const list = view${list.typeName}({ ...data, $type: ${kindIdRef(entry)} }, tree);`,
		`  return ${castToParsed('{ ...list, $type: data.$type, content: list }', parsed)};`,
		'}'
	].join('\n');
}

type RecordPlaces = ReadonlyMap<string, RecordPlace>;

function placeIn(places: RecordPlaces, storageKey: string): RecordPlace {
	const place = places.get(storageKey);
	if (place === undefined) throw new Error(`emitWrap: slot '${storageKey}' has no record place`);
	return place;
}

function cellArgs(place: RecordPlace, list = false): string {
	if ('bit' in place || 'count' in place) throw new Error(`emitWrap: the presence word ${place.word} is not a cell`);
	if (!list && place.run) throw new Error(`emitWrap: the list cell at word ${place.word} is read as one item`);
	return list ? `${place.word}, ${place.run}` : `${place.word}`;
}

interface SlotAccessorConfig {
	readonly elemType: string;
	readonly required: boolean;
	readonly storageInfo: ReturnType<typeof resolveFieldStorageInfo>;
	readonly blank: boolean;
	readonly source: AssembledNonterminal;
}

interface HoistReader {
	readonly accessor: AccessorSlot;
	readonly node: AuthoredCompound | AssembledList;
}

interface Hoist {
	readonly readers: readonly HoistReader[];
	readonly list: boolean;
	readonly itemsAt: number | undefined;
	readonly itemsHop: string | undefined;
}

function hoistedExpr(expr: string, hoist: Hoist | undefined, hop: (reader: HoistReader) => string): string {
	return hoist === undefined ? expr : `hoistRead(${expr}, [${[...hoist.readers.slice(0, hoist.itemsAt).map(hop), ...(hoist.itemsHop === undefined ? [] : [hoist.itemsHop])].join(', ')}], ${hoist.list})`;
}

function slotReadExpr(slot: SlotModel, config: SlotAccessorConfig): string {
	const one = config.required ? config.elemType : `${config.elemType} | undefined`;
	if (!storesNodes(config.storageInfo)) return blankForRead(config.blank, `this.${slot.storageKey}`);
	const key = asciiJson(slot.storageKey);
	if (slot.arity === 'many') return `hydrateSlots<${config.elemType}>(this, ${key}, tree)`;
	return spelledReadExpr(config.source, `hydrateSlot<${one}>(this, ${key}, tree)`);
}

const SAFE_IDENT_KEY = /^_[A-Za-z_$][A-Za-z0-9_$]*$/;

function dataAccessExpr(dataExpr: string, storageKey: string): string {
	return SAFE_IDENT_KEY.test(storageKey) ? `${dataExpr}.${storageKey}` : `${dataExpr}[${asciiJson(storageKey)}]`;
}

interface AccessorSlot {
	readonly slot: SlotModel;
	readonly config: SlotAccessorConfig;
	readonly hoist?: Hoist;
}

function fieldAccessorSlots(
	slots: readonly AssembledNonterminal[],
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): AccessorSlot[] {
	return slots.map((slot) => ({
		slot,
		config: { elemType: fieldElementType(slot, nodeMap, kindEntries), required: isRequired(slot), storageInfo: resolveFieldStorageInfo(slot, nodeMap), blank: hasBlankArm(slot), source: slot }
	}));
}

function listAccessorSlots(node: AssembledList, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): AccessorSlot[] {
	if (node.slots.length > 1) return fieldAccessorSlots(node.slots, kindEntries, nodeMap);
	const content = canonicalSeparatedListField(node);
	return [
		{
			slot: { name: content.name, propertyName: content.propertyName, storageKey: content.storageKey, arity: 'many' },
			config: { elemType: fieldElementType(content, nodeMap, kindEntries), required: node.nonEmpty, storageInfo: resolveFieldStorageInfo(content, nodeMap), blank: hasBlankArm(content), source: content }
		}
	];
}

function rawAccessorSlotsOf(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): AccessorSlot[] {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledList ? listAccessorSlots(nodeStorage, kindEntries, nodeMap) : fieldAccessorSlots(nodeStorage.slots, kindEntries, nodeMap);
}

function hoistOf(holder: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, accessor: AccessorSlot, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): Hoist | undefined {
	const chain = wrapperChainFor(nodeMap, holder.kind, accessor.slot.name);
	if (chain === undefined) return undefined;
	const readers = chain.storage.map((kind, hop): HoistReader => {
		const node = nodeMap.nodes.get(kind) as AuthoredCompound | AssembledList;
		const slots = rawAccessorSlotsOf(node, kindEntries, nodeMap);
		const found = node instanceof AssembledList ? slots[0] : slots.find((candidate) => candidate.slot.name === chain.slots[hop]!.name);
		if (found === undefined) throw new Error(`emitWrap: the wrapper '${kind}' of '${holder.kind}.${accessor.slot.name}' has no accessor for its slot '${chain.slots[hop]!.name}'`);
		return { accessor: found, node };
	});
	return { readers, list: chainReadsAsList(nodeMap, chain, accessor.config.source), itemsAt: chainItemsAt(nodeMap, chain), itemsHop: chainItemsAt(nodeMap, chain) === undefined ? undefined : chainItemsHop(nodeMap, chain, chainItemsAt(nodeMap, chain)!) };
}

function accessorSlotsOf(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): AccessorSlot[] {
	return rawAccessorSlotsOf(node, kindEntries, nodeMap).map((accessor) => {
		const hoist = hoistOf(node, accessor, kindEntries, nodeMap);
		return hoist === undefined ? accessor : { ...accessor, hoist };
	});
}

function settersOf(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], plan: SeatPlan): SetterEntry[] {
	const nodeStorage = storageNodeOf(node);
	const own = nodeStorage instanceof AssembledList ? [...inlineSetters(node, nodeMap, kindEntries), ...listOptionSetters(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries)] : inlineSetters(node, nodeMap, kindEntries);
	return delimitedSetters(node, seatedSetters(withHoists(own, node, nodeMap, kindEntries, 'RAW.'), plan));
}

function delimitedSetters(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, setters: SetterEntry[]): SetterEntry[] {
	const spec = node.rawFactoryName === undefined ? undefined : `RAW.${delimitedSpecName(node.rawFactoryName)}`;
	const check = spec === undefined ? undefined : delimitedCheck(node, storageNodeOf(node).slots, spec, 'edited', (f) => `edited.${f.propertyName}()`);
	return check === undefined ? setters : setters.map((setter) => ({ ...setter, body: `{ const edited = ${setter.body}; ${check}; return edited; }` }));
}

function wrapHeld(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>): HeldLocal[] {
	return [
		{ local: 'data', type: `T.${node.typeName}`, key: 'INPUT' },
		{ local: 'tree', type: 'TreeHandle', key: 'READ_TREE' }
	];
}

const WRAP_LINE = 'const _wrap = (data: object, tree: TreeHandle): unknown => wrapNode(data as _UntypedNode, tree);';

const SLOT_HYDRATORS: readonly (readonly [name: string, source: readonly string[]])[] = [
	['hydrateSlot', ['function hydrateSlot<T>(node: object, key: string, tree: TreeHandle): ParsedOfData<T> {', '  return hydrateSlotWith(node, key, tree, _wrap) as ParsedOfData<T>;', '}']],
	['hydrateSlots', ['function hydrateSlots<T>(node: object, key: string, tree: TreeHandle): readonly ParsedOfData<T>[] {', '  return hydrateSlotsWith(node, key, tree, _wrap) as readonly ParsedOfData<T>[];', '}']]
];

function accessorNamesOf(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): string[] {
	return rawAccessorSlotsOf(node, kindEntries, nodeMap).map(({ slot }) => slot.propertyName);
}

function nativeReaderName(storage: 'object' | 'record', node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, accessor: AccessorSlot): string {
	return `${storage === 'object' ? 'wrap' : 'view'}${node.typeName}$${accessor.slot.propertyName}$native`;
}

function objectNativeReaders(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): string[] {
	return accessorSlotsOf(node, kindEntries, nodeMap)
		.filter(({ hoist }) => hoist !== undefined)
		.map((accessor) =>
			[
				`function ${nativeReaderName('object', node, accessor)}(this: object) {`,
				'  const tree = (this as Held)[READ_TREE]!;',
				`  return ${slotReadExpr(accessor.slot, accessor.config)};`,
				'}'
			].join('\n')
		);
}

function emitSeparatedListWrap(node: AssembledList | AssembledAlias<AssembledList>, kindEntries: readonly KindEnumEntry[], ctx: InnerSideCtx): string | undefined {
	const { nodeMap } = ctx;
	if (!node.rawFactoryName) return undefined;
	const canonical = canonicalSeparatedListField(storageNodeOf(node));
	const parsedType = declaredParsedType(node);
	const plan = seatPlanOf(node, nodeMap, kindEntries, 'RAW.');
	const kindMembers = `O.${objectMembersOf(node.typeName)}`;
	const view = listSelfViewParts(listSelfViewPlan(node, nodeMap, kindEntries), { elements: dataAccessExpr('data', canonical.storageKey) }, canonical.propertyName, 'wrap', `wrap${node.typeName}`, kindMembers);
	const members = nodeMemberParts({
		members: kindMembers,
		setters: { kind: node.kind, prefix: `wrap${node.typeName}`, entries: settersOf(node, nodeMap, kindEntries, plan), held: wrapHeld(node) },
		accessors: accessorNamesOf(node, kindEntries, nodeMap),
		extra: view.members,
		tail: view.tail,
		trivia: triviaPositionsOf(node.kind, ctx),
		parsed: true,
		root: node.grammarRoot
	});
	return [
		...view.hoisted,
		`export function wrap${node.typeName}(data: T.${node.typeName}, tree: TreeHandle)${returnAnnotation(parsedType)} {`,
		'  const handle = currentHandle();',
		ROUTE_LINE,
		...view.prelude,
		'  const node = {',
		'    ...data,',
		...typeStampLines(node, kindEntries),
		...members.members,
		'  };',
		...members.after,
		...view.postlude,
		`  return ${castToParsed('node', parsedType)};`,
		'}',
		...members.hoisted
	].join('\n');
}

function emitFieldCarryingWrap(node: AuthoredCompound | AssembledAlias<AuthoredCompound>, kindEntries: readonly KindEnumEntry[], ctx: InnerSideCtx): string {
	const { nodeMap } = ctx;
	const parsedType = declaredParsedType(node);
	const plan = seatPlanOf(node, nodeMap, kindEntries, 'RAW.');
	const owner = plan.viewPlan?.owner;
	const kindMembers = `O.${objectMembersOf(node.typeName)}`;
	const view = plan.viewPlan !== undefined && owner !== undefined ? ownerViewParts(plan.viewPlan, dataAccessExpr('data', owner.storage), owner.accessor, 'wrap', `wrap${node.typeName}`, kindMembers) : undefined;
	const groupRead = ({ stored, group }: GroupSeatHint): string => `hydrateSlot<T.${group} | undefined>(node, ${asciiJson(stored)}, tree)`;
	const members = nodeMemberParts({
		members: kindMembers,
		setters: { kind: node.kind, prefix: `wrap${node.typeName}`, entries: settersOf(node, nodeMap, kindEntries, plan), held: wrapHeld(node), readers: groupSeatReaders(plan, groupRead) },
		accessors: accessorNamesOf(node, kindEntries, nodeMap),
		extra: [...(view?.members ?? []), ...groupSeatMembers(plan, kindMembers, (stored) => `${dataAccessExpr('data', stored)} === undefined`)],
		tail: view?.tail,
		trivia: triviaPositionsOf(node.kind, ctx),
		parsed: true,
		...(hasShapes(node, nodeMap, kindEntries) ? { shapes: true as const } : {}),
		root: node.grammarRoot
	});
	return [
		...(view?.hoisted ?? []),
		`export function wrap${node.typeName}(data: T.${node.typeName}, tree: TreeHandle)${returnAnnotation(parsedType)} {`,
		'  const handle = currentHandle();',
		ROUTE_LINE,
		...(view?.prelude ?? []),
		'  const node = {',
		'    ...data,',
		...typeStampLines(node, kindEntries),
		...members.members,
		'  };',
		...members.after,
		...(view?.postlude ?? []),
		`  return ${castToParsed('node', parsedType)};`,
		'}',
		...members.hoisted
	].join('\n');
}

export interface HandleShared {
	readonly setters: Set<string>;
	inner: boolean;
}

function handleReadExpr({ slot, config }: AccessorSlot, places: RecordPlaces): string {
	const one = config.required ? config.elemType : `${config.elemType} | undefined`;
	const place = placeIn(places, slot.storageKey);
	if ('count' in place) return `recordCount(this, ${place.word})`;
	if ('bit' in place) return `recordFlag(this, ${place.word}, ${place.bit})`;
	if (!storesNodes(config.storageInfo)) return place.run ? `childItems(this, ${cellArgs(place, true)})` : blankForRead(config.blank, `childSlot(this, ${cellArgs(place)})`);
	if (slot.arity === 'many') return `viewSlots<${config.elemType}>(this, ${cellArgs(place, true)})`;
	const args = cellArgs(place);
	const spellings = spelledReadOf(config.source)?.spellings;
	const tail = spellings === undefined ? '' : `, ${asciiJson(spellings)}`;
	return `viewSlot<${one}>(this, ${args}${tail})`;
}

function handleAccessorBody(accessor: AccessorSlot, places: RecordPlaces, nodeMap: NodeMap): string {
	const hop = ({ accessor: reader, node }: HoistReader): string => {
		const wrapperPlaces = recordPlacesOf(node, nodeMap);
		if (wrapperPlaces === undefined) throw new Error(`emitWrap: the wrapper '${node.kind}' has no record places`);
		return `function (this: RecordHandle) { return ${handleReadExpr(reader, wrapperPlaces)}; }`;
	};
	return `return ${hoistedExpr(handleReadExpr(accessor, places), accessor.hoist, hop)}`;
}

interface HandleListParts {
	readonly functions: readonly string[];
	readonly fields: readonly string[];
	readonly tail: readonly string[];
	readonly after: readonly string[];
	readonly cache: string;
}

const EMPTY_CACHE = 'undefined as Record<number, unknown> | undefined';

const NO_LIST: HandleListParts = { functions: [], fields: [], tail: [], after: [], cache: EMPTY_CACHE };

interface ListSeparatorMember {
	readonly functions: readonly string[];
	readonly value: string;
}

function listSurface(view: ListViewPlan, prefix: string, read: readonly string[], optionValue: (key: string) => string, after: readonly string[], separator: ListSeparatorMember): HandleListParts {
	const wrapper = view.wrapper === undefined ? [] : [`const ${prefix}$wrapper = ${view.wrapper};`];
	const options = view.options.filter((option) => option.key !== 'separator');
	const separated = view.options.some((option) => option.key === 'separator');
	return {
		functions: [...wrapper, ...read, ...(separated ? separator.functions : [])],
		fields: [
			'    length: 0,',
			...LIST_SURFACE_LINES,
			...options.map((option) => `    ${option.key}: undefined as unknown,`),
			...(separated ? [`    separator: ${separator.value},`] : [])
		],
		tail: LIST_SYMBOL_LINES,
		after: [
			...after,
			...options.map((option) => `  node.${option.key} = ${optionValue(option.key)} ?? ${option.default};`),
			listReadPostlude(prefix)
		],
		cache: EMPTY_CACHE
	};
}

function listWrapperOf(view: ListViewPlan, prefix: string): string {
	return view.wrapper === undefined ? 'undefined' : `${prefix}$wrapper`;
}

function selfListParts(node: AssembledList | AssembledAlias<AssembledList>, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap, places: RecordPlaces, prefix: string): HandleListParts {
	const self = canonicalSeparatedListField(storageNodeOf(node));
	const view = listSelfViewPlan(node, nodeMap, kindEntries);
	return listSurface(
		view,
		prefix,
		listReadLines(prefix, undefined, self.propertyName, listWrapperOf(view, prefix)),
		(key) => {
			if (key === 'delimiter') return 'recordDelimiter(node)';
			throw new Error(`a record handle's list option '${key}' has no record reader: a parsed list's separator is its tree's`);
		},
		[`  node.length = recordLength(node, ${cellArgs(placeIn(places, self.storageKey), true)});`],
		{ functions: [], value: 'listSeparator' }
	);
}

function ownerListParts(view: ListViewPlan, owner: NonNullable<ListViewPlan['owner']>, places: RecordPlaces, prefix: string): HandleListParts {
	const parts = listSurface(
		view,
		prefix,
		listReadLines(prefix, owner.accessor, view.elements, listWrapperOf(view, prefix)),
		(key) => `listOption(listView.list, ${asciiJson(key)}, undefined)`,
		[
			`  const listView = ownerView(childSlot(node, ${cellArgs(placeIn(places, owner.storage))}, _wrap), ${asciiJson(view.count)}, (list) => hydrate(list, tree));`,
			'  node.length = listView.length ?? 0;'
		],
		{
			functions: [
				`function ${prefix}$separator(this: { readonly ${owner.accessor}: () => unknown }): unknown {`,
				`  return (this.${owner.accessor}() as { readonly separator?: () => unknown } | null | undefined)?.separator?.();`,
				'}'
			],
			value: `${prefix}$separator`
		}
	);
	return { ...parts, cache: '(data as Partial<RecordHandle>).$cache' };
}

function handleListParts(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, plan: SeatPlan, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap, places: RecordPlaces, prefix: string): HandleListParts {
	if (storageNodeOf(node) instanceof AssembledList) return selfListParts(node as AssembledList | AssembledAlias<AssembledList>, kindEntries, nodeMap, places, prefix);
	const owner = plan.viewPlan?.owner;
	return plan.viewPlan === undefined || owner === undefined ? NO_LIST : ownerListParts(plan.viewPlan, owner, places, prefix);
}

function emitRecordHandle(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindEntries: readonly KindEnumEntry[], ctx: InnerSideCtx, places: RecordPlaces, shared: HandleShared): string {
	const { nodeMap } = ctx;
	const parsedType = declaredParsedType(node);
	const plan = seatPlanOf(node, nodeMap, kindEntries, 'RAW.');
	const prefix = `view${node.typeName}`;
	const functions: string[] = [];
	const member = (name: string, body: string): string => {
		const fn = `${prefix}$${name}`;
		functions.push(`function ${fn}(this: RecordHandle) {`, `  ${body};`, '}');
		return fn;
	};
	const accessors = accessorSlotsOf(node, kindEntries, nodeMap);
	const fields = accessors.map((accessor) => `    ${accessor.slot.propertyName}: ${member(accessor.slot.propertyName, handleAccessorBody(accessor, places, nodeMap))},`);
	for (const accessor of accessors.filter(({ hoist }) => hoist !== undefined)) member(`${accessor.slot.propertyName}$native`, `return ${handleReadExpr(accessor, places)}`);
	const presence: string[] = [];
	for (const { hint } of plan.groups) {
		const args = cellArgs(placeIn(places, hint.stored));
		for (const key of hint.keys) {
			const fn = member(key.name, `return groupField(viewSlot<T.${hint.group} | undefined>(this, ${args}), ${asciiJson(key.field ?? key.name)})`);
			fields.push(`    ${key.name}: undefined as typeof ${fn} | undefined,`);
			presence.push(`  node.${key.name} = recordPresent(node, ${args}) ? ${fn} : undefined;`);
		}
	}
	const list = handleListParts(node, plan, kindEntries, nodeMap, places, prefix);
	const setters = settersOf(node, nodeMap, kindEntries, plan).map((setter) => setter.name);
	for (const name of setters) shared.setters.add(name);
	const trivia = triviaPositionsOf(node.kind, ctx);
	if (trivia?.inner === true) shared.inner = true;
	const stamp = envelopesOverList(node, nodeMap).length > 0 ? [] : typeStampLines(node, kindEntries);
	const verbatim = recordVerbatimPlaceOf(node, nodeMap);
	return [
		...functions,
		...list.functions,
		`function ${prefix}(data: RecordPosition, tree: TreeHandle)${returnAnnotation(parsedType)} {`,
		'  const node = {',
		...(stamp.length === 0 ? ['    $type: data.$type,'] : stamp),
		'    $tree: tree,',
		'    $at: data.$at,',
		'    $link: data.$link,',
		'    $cellWord: data.$cellWord,',
		'    $item: data.$item,',
		'    $words: positionWords(data),',
		`    $cache: ${list.cache},`,
		'    $_layout: data.$_layout,',
		...(verbatim === undefined ? [] : ['    $verbatim: undefined as string | undefined,']),
		...(node.grammarRoot ? [ROOT_ERRORS_LINE, ROOT_SAVE_LINE] : []),
		...fields,
		...list.fields,
		'    $with: undefined as unknown as object,',
		...(hasShapes(node, nodeMap, kindEntries) ? ['    $has: hasSlot,'] : []),
		'    $render: handleRender,',
		'    toString: handleToString,',
		'    toJSON: refuseJSON,',
		'    $equals: nodeEquals,',
		...(trivia === undefined ? [] : ['    $trivia: undefined as unknown as object,']),
		'    $query: data.$_layout === undefined ? undefined : handleQuery,',
		'    $snapshot: data.$_layout === undefined ? undefined : handleSnapshot,',
		'    $engine: handleEngine,',
		...list.tail,
		'    [SELF]: undefined as unknown as object,',
		'    [Symbol.dispose]: handleDispose',
		'  };',
		'  node[SELF] = node;',
		receivedMembers('$with', setters.map((name) => `${name}: $with$${name}`)),
		...(trivia === undefined ? [] : [receivedMembers('$trivia', triviaSides(trivia).map((side) => `${side}: $trivia$${side}`))]),
		...(verbatim === undefined ? [] : [`  node.$verbatim = viewSlot<string | undefined>(node, ${cellArgs(verbatim)});`]),
		...presence,
		...list.after,
		`  return ${castToParsed('node', parsedType)};`,
		'}'
	].join('\n');
}

function handleSharedLines(shared: HandleShared): string[] {
	const trivia = (side: string): string[] => [
		`function $trivia$${side}(this: Received<RecordPosition>, ...items: unknown[]): unknown {`,
		`  return handleTrivia(receiverOf(this, '$trivia.${side}'), _wrap, '${side}', items);`,
		'}'
	];
	return [
		...trivia('leading'),
		...trivia('trailing'),
		...(shared.inner ? trivia('inner') : []),
		...[...shared.setters].sort().flatMap((name) => [
			`function $with$${name}(this: Received<RecordPosition>, ...args: unknown[]): unknown {`,
			`  return rowWith(receiverOf(this, ${asciiJson(`$with.${name}`)}), _wrap, ${asciiJson(name)}, args);`,
			'}'
		])
	];
}

function admittedSlot(kindId: string, slot: string, value: string): string {
	return `admitSlot(handle, ${kindId}, ${asciiJson(slot)}, ${value})`;
}

function inlineSetters(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): SetterEntry[] {
	const nodeStorage = storageNodeOf(node);
	const wrapFn = `wrap${node.typeName}`;
	const restSlots = new Set(
		(builtTypeSurfaceOf(nodeMap.nodes.get(node.kind)!, nodeMap, kindEntries)?.setters ?? [])
			.filter((setter) => setter.rest)
			.map((setter) => setter.name)
	);
	const formDefined = formDefinedProperties(node, nodeMap);
	const branch = coOptionalBranchOfNode(node);
	if (node.kindEntry === undefined) return [];
	const kindId = kindIdRef(kindEnumEntryOf(node.kindEntry, kindEntries));
	const itemsOptions = itemsOptionsOf(node, nodeMap, kindEntries);
	const lone = nodeStorage instanceof AssembledList ? loneItemDelimiter(nodeStorage) : undefined;
	const optionStore = (key: string, items: string, given?: GivenOption): string => {
		const slot = nodeStorage.slots.find((option) => option.propertyName === key);
		const storage = slot?.storageKey ?? `_${key}`;
		const rule = key === 'delimiter' ? lone : undefined;
		const kept = rule === undefined ? `data.${storage}` : `(${rule.dropped(items, `data.${storage}`)} ? undefined : data.${storage})`;
		const set = given === undefined || rule === undefined ? given?.(key) : `(${rule.dropped(items, given(key))} ? ${rule.refusal} : ${given(key)})`;
		const value = set === undefined ? kept : `${set} ?? ${kept}`;
		return `${storage}: ${slot === undefined ? value : admittedSlot(kindId, key, value)}`;
	};
	return nodeStorage.slots.filter((f) => !formDefined.has(f.propertyName)).map((f) => {
		const method = f.propertyName;
		const envelopeType = splicedEnvelopeType(f, nodeMap, kindEntries);
		const admitted = envelopeType === undefined ? '' : ` | ${envelopeType}`;
		const acrossArms = (value: string, setOf: (cleared: string) => string): string =>
			isAuthoredCompound(node) ? setAcrossArms(node, nodeStorage.slots, f, value, (cleared) => setOf(clearedSlotEntries(cleared, 'storage').map((entry) => `${entry}, `).join('')), (other) => `data.${other.storageKey}`) : setOf('');
		if (isMultiple(f) && restSlots.has(method)) {
			const storageList = storedSlotType(f, node.typeName);
			if (finalSeatOf(f) !== undefined && admitted !== '')
				throw emitShapeFailure({ code: 'final-seat-with-envelope', message: `wrap: ${node.kind}.${f.name} has a final seat and admits the envelope ${envelopeType}; a rest setter cannot type both` });
			const restType = finalSeatOf(f) === undefined ? slotListTypeOf(f, () => `${storageList}[number]${admitted}`, 'mutable', isAuthoredCompound(node) && armRequiredSlot(node, nodeStorage.slots, f)) : storageList;
			const itemsSet = (items: string, options: string): string =>
				acrossArms(items, (cleared) => `${wrapFn}({ ...$edited(data), ${cleared}${f.storageKey}: ${admittedSlot(kindId, method, splicedEnvelopeAdmission(f, items, nodeMap, kindEntries, node.typeName))}${options} }, tree)`);
			return {
				name: method,
				params: `...v: ${restType}`,
				body: leadingOptionsSet(
					itemsOptions?.slot === f ? itemsOptions.options : undefined,
					(items) => itemsSet(items, lone === undefined ? '' : `, ${optionStore('delimiter', items)}`),
					(items, given) => itemsSet(items, itemsOptions!.options.keys.map((key) => `, ${optionStore(key, items, given)}`).join('')),
					'v'
				)
			};
		}
		const setterValueType = `${storedSlotType(f, node.typeName)}${admitted}${hasBlankArm(f) ? ' | null' : ''}`;
		const joinsBranch = branch?.needed.includes(method) === true;
		const branchDefaults = joinsBranch
			? nodeStorage.slots
					.filter((option) => branch!.options.includes(option.propertyName) && option.optionDefaultArm !== undefined)
					.map((option) => `, ${option.storageKey}: data.${option.storageKey} ?? ${asciiJson(option.optionDefaultArm)}`)
					.join('')
			: '';
		const input =
			resolveFieldStorageInfo(f, nodeMap).kind === 'count'
				? storageCallExpr('v', slotStorageCoercion(f, nodeMap, kindEntries, false), false)
				: branch?.options.includes(method) === true && f.optionDefaultArm !== undefined
					? `(${nodeStorage.slots.filter((slot) => branch!.keys.includes(slot.propertyName)).map((slot) => `data.${slot.storageKey} !== undefined`).join(' || ')} ? (v ?? ${asciiJson(f.optionDefaultArm)}) : undefined)`
					: 'v';
		const setOf = (cleared: string): string =>
			`${wrapFn}({ ...$edited(data), ${cleared}${f.storageKey}: ${admittedSlot(kindId, method, splicedEnvelopeAdmission(f, blankFromInput(hasBlankArm(f), input), nodeMap, kindEntries, node.typeName))}${branchDefaults} }, tree)`;
		const set = acrossArms('v', setOf);
		return {
			name: method,
			params: `v: ${setterValueType}`,
			body:
				branch?.needed.includes(method) === true
					? `v === undefined ? ${wrapFn}({ ...$edited(data), ${branch.storageKeys.map((key) => `${key}: undefined`).join(', ')} }, tree) : ${set}`
					: set
		};
	});
}

function listOptionSetters(node: AssembledList | AssembledAlias<AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): SetterEntry[] {
	const surface = separatedListSurface(node, nodeMap, kindEntries);
	const nodeStorage = storageNodeOf(node);
	const lone = loneItemDelimiter(nodeStorage);
	const items = `storedElements(data.${canonicalSeparatedListField(nodeStorage).storageKey})`;
	const stored = (key: string): string => (key === 'delimiter' && lone !== undefined ? `${lone.dropped(items, 'v')} ? ${lone.refusal} : v` : 'v');
	return listOptionKeys(surface).map((key) => ({
		name: key,
		params: `v: NonNullable<(${surface.optionsType})[${asciiJson(key)}]>`,
		body: `wrap${node.typeName}({ ...$edited(data), _${key}: ${stored(key)} }, tree)`
	}));
}

const LEAF_WRAPS: Readonly<Record<'wrapLeaf' | 'wrapInteriorLeaf', TriviaPositions | undefined>> = { wrapLeaf: { inner: false }, wrapInteriorLeaf: undefined };

const ERROR_WRAP = 'wrapError';

function textWrapLines(name: string, trivia: TriviaPositions | undefined, leaf: boolean): string[] {
	const members = nodeMemberParts({ members: name, accessors: [], parsed: true, trivia, text: true, ...(leaf ? { leaf: true as const } : {}) });
	return [
		`function ${name}(data: _UntypedNode, _tree: TreeHandle): object {`,
		'  const handle = currentHandle();',
		ROUTE_LINE,
		'  const node = {',
		'    ...data,',
		...members.members.map((line) => line.slice(2)),
		'  };',
		...members.after,
		'  return node;',
		'}',
		''
	];
}

export class WrapEmitter implements CodegenEmitter<string> {
	readonly #ctx: EmitWrapConfig;
	readonly #kindEntries: readonly KindEnumEntry[];
	readonly #inlineKinds: readonly string[] | undefined;
	readonly #synthesizedKinds: ReadonlySet<string> | undefined;
	readonly #canonicalAliasSourceKinds: ReadonlySet<string>;
	readonly #rootKind: string | undefined;
	readonly #output: string[] = [];
	readonly #views: string[] = [];
	readonly #emittedStructuralKinds = new Set<string>();
	readonly #viewKinds = new Set<string>();
	readonly #leafWraps = new Set<keyof typeof LEAF_WRAPS>();
	readonly #shared: HandleShared = { setters: new Set(), inner: false };
	#rootTreeTypeName: string | undefined;
	#rootMember: string | undefined;

	get rootTreeTypeName(): string | undefined {
		return this.#rootTreeTypeName;
	}

	constructor(config: EmitWrapConfig) {
		const { nodeMap, generatedIdTables, inlineKinds, synthesizedKinds, rootKind } = config;
		this.#ctx = config;
		this.#kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		this.#inlineKinds = inlineKinds;
		this.#synthesizedKinds = synthesizedKinds;
		this.#canonicalAliasSourceKinds = new Set(collectAliasTargetToSourceMap(nodeMap).values());
		this.#rootKind = rootKind;
	}

	emitBranch(node: AuthoredCompound | AssembledAlias<AuthoredCompound>): void {
		wrap.branch(this.#output, node, this.#kindEntries, this.#ctx);
		this.#emittedStructuralKinds.add(node.kind);
		this.#emitView(node);
	}

	emitSeparatedList(node: AssembledList | AssembledAlias<AssembledList>): void {
		wrap.separatedList(this.#output, node, this.#kindEntries, this.#ctx);
		this.#emittedStructuralKinds.add(node.kind);
		this.#emitView(node);
	}

	#emitView(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>): void {
		if (wrap.view(this.#views, node, this.#kindEntries, this.#ctx, this.#shared)) this.#viewKinds.add(node.kind);
	}

	dispatchNode(kind: string, node: AssembledNode): void {
		let emission = classifyWrapEmission(kind, node, {
			kindEntries: this.#kindEntries,
			inlineKinds: this.#inlineKinds,
			synthesizedKinds: this.#synthesizedKinds
		});
		if (
			(emission === 'skip-missing-parser-symbol' || emission === 'skip-synthesized-kind') &&
			this.#canonicalAliasSourceKinds.has(kind)
		) {
			emission = 'emit';
		}
		if (
			emission === 'skip-inline-kind' ||
			emission === 'skip-synthesized-kind' ||
			emission === 'skip-missing-parser-symbol'
		) {
			reportSkippedParserSymbol(kind, 'wrap', emission);
		}
		if (emission !== 'emit') return;
		switch (node.modelType) {
			case 'alias':
				switch (node.storageNode.modelType) {
					case 'list':
						this.emitSeparatedList(node as AssembledAlias<AssembledList>);
						break;
					case 'envelope':
					case 'branch':
					case 'lexedPattern':
					case 'polymorph':
					case 'supertypeEnvelope':
						this.emitBranch(node as AssembledAlias<AuthoredCompound>);
						break;
					default:
						break;
				}
				break;
			case 'envelope':
			case 'branch':
			case 'lexedPattern':
			case 'polymorph':
			case 'supertypeEnvelope':
				this.emitBranch(node);
				break;
			case 'list':
				this.emitSeparatedList(node);
				break;
			default:
				break;
		}
	}

	#wrapTableRows(): { readonly wraps: Map<string, string>; readonly views: Map<string, string>; readonly natives: Map<string, string> } {
		const rows = new Map<string, { row: string; view: string | undefined; native: string | undefined; exact: boolean }>();
		for (const [kind, node] of this.#ctx.nodeMap.nodes) {
			if (!isSlotBearingCompound(node) || !this.#emittedStructuralKinds.has(kind)) continue;
			if (node.kindEntry === undefined) {
				console.warn(
					`[codegen] wrap dispatch: '${kind}' resolves to no catalog entry — no numeric dispatch row and no $with setters emitted (no parser-issued $type can reach it)`
				);
				continue;
			}
			const entry = kindEnumEntryOf(node.kindEntry, this.#kindEntries);
			if (node.modelType === 'supertypeEnvelope' && (entry.parseId ?? entry.id) !== node.aliasTypeId) {
				throw new Error(
					`emitWrap: alias envelope '${kind}' has no catalog entry for its type id ${node.aliasTypeId} — the reader stamps that id and nothing could dispatch it`
				);
			}
			const folded = (node.foldedKinds ?? []).flatMap((member) => this.#kindEntries.filter((own) => own.id === member.kindId && own.member !== entry.member));
			for (const [own, exact] of [[entry, node.modelType === 'supertypeEnvelope' || entry.kind === kind] as const, ...folded.map((own) => [own, true] as const)]) {
				const row = `  [${kindIdRef(own)}]: (d, t) => wrap${node.typeName}(d as unknown as T.${node.typeName}, t),`;
				const view = this.#viewKinds.has(kind) ? `  [${kindIdRef(own)}]: view${node.typeName},` : undefined;
				const native = this.#nativeRow(node, kindIdRef(own));
				const existing = rows.get(own.member);
				if (existing === undefined || (exact && !existing.exact)) rows.set(own.member, { row, view, native, exact });
			}
		}
		const table = new Map([...rows].map(([member, { row }]) => [member, row]));
		const views = new Map([...rows].flatMap(([member, { view }]) => (view === undefined ? [] : [[member, view] as const])));
		const natives = new Map([...rows].flatMap(([member, { native }]) => (native === undefined ? [] : [[member, native] as const])));
		const unread = new Set([...whitespaceTriviaKinds(this.#ctx.nodeMap), ...depthTriviaKinds(this.#ctx.nodeMap)]);
		const extras = [...triviaKinds(this.#ctx.nodeMap)].filter((kind) => !unread.has(kind));
		const leafNodes = [...storedTextKinds(this.#ctx.nodeMap, this.#kindEntries).map((stored) => stored.node), ...extras.flatMap((kind) => this.#ctx.nodeMap.nodes.get(kind) ?? [])];
		for (const leafNode of leafNodes) {
			if (leafNode.kindEntry === undefined) continue;
			const leafEntry = kindEnumEntryOf(leafNode.kindEntry, this.#kindEntries);
			if (table.has(leafEntry.member)) continue;
			const leaf = triviaPositionsOf(leafNode.kind, this.#ctx) === undefined ? 'wrapInteriorLeaf' : 'wrapLeaf';
			this.#leafWraps.add(leaf);
			table.set(leafEntry.member, `  [${kindIdRef(leafEntry)}]: (d, t) => ${leaf}(d, t),`);
		}
		const error = errorKindEntry(this.#kindEntries, 'wrap dispatch');
		table.set(error.member, `  [${kindIdRef(error)}]: (d, t) => ${ERROR_WRAP}(d, t),`);
		return { wraps: table, views, natives };
	}

	#nativeRow(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindId: string): string | undefined {
		const hoisted = accessorSlotsOf(node, this.#kindEntries, this.#ctx.nodeMap).filter(({ hoist }) => hoist !== undefined);
		if (hoisted.length === 0) return undefined;
		const entries = hoisted.map((accessor) => {
			const object = nativeReaderName('object', node, accessor);
			const record = nativeReaderName('record', node, accessor);
			const read = this.#viewKinds.has(node.kind) ? `isRecordPosition(this) ? ${record}.call(this as unknown as RecordHandle) : ${object}.call(this)` : `${object}.call(this)`;
			return `${accessor.slot.propertyName}(this: object) { return ${read}; }`;
		});
		return `  [${kindId}]: Object.freeze({ ${entries.join(', ')} }),`;
	}

	#rootTreeLines(rows: ReadonlyMap<string, string>): string[] {
		if (this.#rootKind === undefined) return [];
		const rootStamp = this.#ctx.nodeMap.nodes.get(this.#rootKind)?.kindEntry;
		const rootEntry = rootStamp === undefined ? undefined : kindEnumEntryOf(rootStamp, this.#kindEntries);
		if (rootEntry === undefined || !rows.has(rootEntry.member)) {
			throw new Error(`emitWrap: root kind '${this.#rootKind}' has no wrap-table row — cannot name the wrapped root surface`);
		}
		this.#rootTreeTypeName = `${rootEntry.member}Tree`;
		this.#rootMember = rootEntry.member;
		const empty = this.#rootEmptyForm();
		return [
			'/** The wrapped root of a whole-source parse: what `engine.parse()` returns. */',
			`export type ${this.#rootTreeTypeName} = ${empty === undefined ? `T.ParsedByKindId[TSKindId.${rootEntry.member}]` : `${empty}.Parsed`} & ParsedRoot;`,
			''
		];
	}

	#rootEmptyForm(): string | undefined {
		return this.#rootKind === undefined ? undefined : emptyForms(this.#ctx).get(this.#rootKind)?.typeName;
	}

	finalize(): string {
		const { wraps: rows, views, natives } = this.#wrapTableRows();
		const lines: string[] = [
			GENERATED_HEADER,
			'',
			`import { ${['restItems', 'fillsSlot', 'refuseLostArm', 'refuseLoneDelimiter', 'admitSplicedEnvelope', 'admitSlot', 'markEdited as $edited', 'RECEIVER', 'carryParsedTree', 'indexOf', 'hydrateWith', 'hydrateSlotWith', 'hydrateSlotsWith', 'inTreeEngine', 'currentHandle', 'listSlotWith', 'hoistedWith', 'listElementsHop', 'wrapHoisted', 'isNodeOfKind', 'wholeOr', 'elementsWith', 'seatWith', 'groupField', 'LIST_METHODS', 'listIterator', 'listItems', 'holdReadItems', 'listSeparatorOf', 'listSeparator', 'storedElements', 'ownerView', 'ownerRead', 'ownerElements', 'isCoordinate', 'readNode', 'listOption', 'checkDelimited', ...(anyShapes(this.#ctx.nodeMap, this.#kindEntries) ? ['hasSlot'] : []), 'rebuilt', 'renderText', 'refuseJSON', 'nodeEquals', 'releaseNothing', 'SOURCE', 'Source', 'TREE', 'treeTokenOf', 'queryOf', 'snapshotOf', 'HANDLE', 'SELF', 'takeRoute', 'INPUT', 'READ_TREE', 'WITH', 'receiverOf', 'applySetter', 'objectLeading', 'objectTrailing', ...triviaInnerImports(this.#ctx), 'objectRender', 'objectEngine', 'objectQuery', 'objectText', 'textOf', 'isRecordPosition', 'positionWords', 'recordSlot', 'recordPresent', 'recordCount', 'countStorage', 'recordFlag', 'childSlot', 'childItems', 'recordLength', 'recordDelimiter', 'rowData', 'rowOf', 'rowWith', 'handleTrivia', 'handleRender', 'handleSave', 'handleToString', 'handleEngine', 'handleDispose', 'handleQuery', 'handleSnapshot', 'hoistRead', ...blankArmImports(this.#ctx.nodeMap), ...spelledReadImports(this.#ctx.nodeMap)].join(', ')} } from '@sittir/common/utils';`,
			"import type { Held, Received, RecordHandle, RecordPosition, TreeHandle } from '@sittir/common/utils';",
			"import type { ParsedRoot } from '@sittir/common/engine';",
			"import type { Admit, AnyUntypedNode as _UntypedNode, NativeSlots, NonEmptyArray, TwoOrMoreArray } from '@sittir/types';",
			"import { TSKindId } from './kinds.js';",
			...(this.#rootEmptyForm() !== undefined ? [`import type { ${this.#rootEmptyForm()} } from './types.js';`] : []),
			DELIMITER_IMPORT,
			"import type * as T from './types-internal.js';",
			"import * as RAW from './factories/raw.js';",
			"import * as O from './factories/objects.js';",
			'',
			'export type ParsedOfData<D> = D extends { readonly $type: infer Id }',
			'  ? Id extends keyof T.ParsedByKindId',
			'    ? T.ParsedByKindId[Id]',
			'    : D',
			'  : D;',
			WRAP_LINE,
			'/** A stored value as an accessor returns it: a coordinate read `depth` levels down and wrapped, a node wrapped, anything else as it is. */',
			'export function hydrate<T>(value: T, tree: TreeHandle, depth?: number): ParsedOfData<T> {',
			'  return hydrateWith(value, tree, _wrap, depth) as ParsedOfData<T>;',
			'}',
			'function viewSlot<T>(view: RecordHandle, word: number, spellings?: Readonly<Record<string, string>>): ParsedOfData<T> {',
			'  return childSlot(view, word, _wrap, spellings) as ParsedOfData<T>;',
			'}',
			'function viewSlots<T>(view: RecordHandle, word: number, run: boolean): readonly ParsedOfData<T>[] {',
			'  return childItems(view, word, run, _wrap) as readonly ParsedOfData<T>[];',
			'}',
			''
		];
		for (const source of this.#output) lines.push(source, '');
		for (const source of this.#views) lines.push(source, '');
		if (this.#views.length > 0) lines.push(...handleSharedLines(this.#shared), '');
		for (const [leaf, trivia] of Object.entries(LEAF_WRAPS) as [keyof typeof LEAF_WRAPS, TriviaPositions | undefined][]) {
			if (this.#leafWraps.has(leaf)) lines.push(...textWrapLines(leaf, trivia, true));
		}
		lines.push(...textWrapLines(ERROR_WRAP, LEAF_WRAPS.wrapLeaf, false));
		lines.push(
			'const _wrapTable: Record<number, (data: _UntypedNode, tree: TreeHandle) => object> = {',
			...rows.values(),
			'};',
			'',
			'const _viewTable: Record<number, (data: RecordPosition, tree: TreeHandle) => object> = {',
			...views.values(),
			'};',
			'',
			'export const nativeSlots: NativeSlots = Object.freeze({',
			...natives.values(),
			'});',
			'',
			...this.#rootTreeLines(rows),
			"/** Wrap a node into its kind's node: the node as it crossed, with the kind's members attached. */"
		);
		if (this.#rootTreeTypeName !== undefined) {
			lines.push(
				`export function wrapNode(data: _UntypedNode & { readonly $type: TSKindId.${this.#rootMember} } & ParsedRoot, tree: TreeHandle): ${this.#rootTreeTypeName};`
			);
		}
		lines.push(
			'export function wrapNode<D extends _UntypedNode & { readonly $type: keyof T.ParsedByKindId }>(',
			'  data: D,',
			'  tree: TreeHandle',
			"): T.ParsedByKindId[D['$type'] & keyof T.ParsedByKindId] & Pick<D, Extract<keyof D, keyof ParsedRoot>>;",
			'export function wrapNode(data: _UntypedNode, tree: TreeHandle): unknown;'
		);
		lines.push(
			'export function wrapNode(data: _UntypedNode, tree: TreeHandle): unknown {',
			'  if (isRecordPosition(data)) {',
			'    const view = _viewTable[data.$type];',
			'    if (view === undefined) return wrapNode(rowData(data) as _UntypedNode, tree);',
			'    return inTreeEngine(tree, () => view(data, tree));',
			'  }',
			'  const fn = _wrapTable[data.$type as unknown as number];',
			'  if (fn === undefined) throw new Error(`no wrap reads a node of kind ${data.$type}`);',
			'  return carryParsedTree(data, inTreeEngine(tree, () => fn(data, tree)));',
			'}',
			''
		);
		const readersAt = lines.indexOf(WRAP_LINE) + 1;
		const body = lines.slice(readersAt).join('\n');
		lines.splice(readersAt, 0, ...SLOT_HYDRATORS.flatMap(([name, source]) => (new RegExp(`\\b${name}\\b`).test(body) ? source : [])));
		return pruneUnusedImports(lines, [
			'Delimiter',
			'restItems',
			'fillsSlot',
			'refuseLostArm',
			'refuseLoneDelimiter',
			'admitSlot',
			'listSlotWith',
			'hoistedWith',
			'listElementsHop',
			'wrapHoisted',
			'isNodeOfKind',
			'wholeOr',
			'elementsWith',
			'seatWith',
			'groupField',
			'LIST_METHODS',
			'listIterator',
			'listItems',
			'holdReadItems',
			'listSeparatorOf',
			'listSeparator',
			'storedElements',
			'ownerView',
			'ownerRead',
			'ownerElements',
			'isCoordinate',
			'readNode',
			'listOption',
			'checkDelimited',
			'SOURCE',
			'Source',
			'TREE',
			'treeTokenOf',
			'triviaInner',
			'recordSlot',
			'recordPresent',
			'childSlot',
			'childItems',
			'recordLength',
			'recordCount',
			'countStorage',
			'recordFlag',
			'recordDelimiter',
			'rowOf',
			'rowWith',
			'handleTrivia',
			'positionWords',
			'handleRender',
			'handleSave',
			'handleToString',
			'handleEngine',
			'handleDispose',
			'handleQuery',
			'handleSnapshot',
			'WITH',
			'renderText',
			'queryOf',
			'snapshotOf',
			'textOf',
			'objectRender',
			'objectEngine',
			'objectQuery',
			'objectText',
			'RecordHandle',
			'RecordPosition',
			'admitSplicedEnvelope',
			'Admit',
			'NonEmptyArray',
			'TwoOrMoreArray',
			'RAW',
			'ParsedRoot',
			'spelledMember',
			'blankArmRead',
			'blankArmStored',
			'hydrateSlotWith',
			'hydrateSlotsWith'
		]).join('\n');
	}
}
