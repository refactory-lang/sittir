import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { interiorOf } from '../compiler/model/interior.ts';
import { continuationTriviaKinds, emptyForms, layoutTriviaKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import type { AssembledAlias, AuthoredCompound } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { AbstractAssembledCompound, AssembledEnum, AssembledList, AssembledNonterminal, isNodeRef, spelledReadOf, storageKindOfRef, storageNodeOf, storesNodes } from '../compiler/model/node-map.ts';
import { envelopeListOf, envelopesOverList } from './node-projection.ts';
import type { AssembledNode } from '../compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { hoistReader, interiorReadExpr, LIST_SURFACE_LINES, LIST_SYMBOL_LINES, ROOT_ERRORS_LINE, ROOT_SAVE_LINE, triviaPositionsOf, listReadLines, listReadPostlude, receivedMembers, separatorLines, setterMember, triviaMembers, UPDATE_MEMBER_LINE, WITH_EDITS_MEMBER_LINE, leafViewCalls, viewSwitchLines, VIEW_PARAMETERS } from './node-members.ts';
import { recordViewName, viewedKinds, type ViewedNode } from './viewed-kinds.ts';
import { DELIMITER_IMPORT, isMultiple, isRequired, classifyWrapEmission, canonicalSeparatedListField, reportSkippedParserSymbol, aliasEnvelopesOf, aliasEnvelopeIds, pruneUnusedImports, blankArmImports, blankForRead, spelledReadImports } from './shared.ts';
import { chainReadsAsList } from '../compiler/model/held-lists.ts';
import { wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { chainItemsAt, anyShapes, hasShapes, chainItemsHop, fieldElementType, listSelfViewPlan, seatPlanOf, type ListViewPlan, type SeatPlan } from './factories.ts';
import { kindEnumEntryOf, kindIdRef } from './kind-discriminant.ts';
import { collectKindEntries, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { CodegenEmitter } from './emitter.ts';
import { recordPlacesOf } from './record-construction.ts';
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

export const isNamedByParser = (node: AssembledNode): boolean => node.kindEntry?.anon !== true && node.kindEntry?.hidden !== true;

export function namedUnitKindIds(nodeMap: NodeMap): number[] {
	const members = [...nodeMap.nodes.values()].flatMap((node) => {
		const storage = storageNodeOf(node);
		return storage instanceof AssembledEnum && isNamedByParser(node) ? storage.resolvedKindIds : [];
	});
	return [...new Set([...unitKindIdsWhere(nodeMap, isNamedByParser), ...members])].sort((a, b) => a - b);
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
	readonly settersOf: (kind: string) => readonly string[];
	readonly builtViews: () => ReadonlyMap<number, string>;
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

function typeStampLines(node: Pick<AssembledNode, 'kindEntry'>, kindEntries: readonly KindEnumEntry[]): string[] {
	return node.kindEntry === undefined ? [] : [`    $type: ${kindIdRef(kindEnumEntryOf(node.kindEntry, kindEntries))} as const,`];
}

export namespace wrap {
	export function view(
		output: string[],
		node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>,
		kindEntries: readonly KindEnumEntry[],
		ctx: EmitWrapConfig
	): boolean {
		const { nodeMap } = ctx;
		if (!node.rawFactoryName) return false;
		if (node.modelType === 'supertypeEnvelope') {
			const list = envelopeListOf(node, nodeMap);
			if (list === undefined) return viewPlaces(output, node, kindEntries, ctx);
			output.push(emitEnvelopeOverListHandle(node, list, kindEntries));
			return true;
		}
		return viewPlaces(output, node, kindEntries, ctx);
	}
}

function viewPlaces(
	output: string[],
	node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>,
	kindEntries: readonly KindEnumEntry[],
	ctx: EmitWrapConfig
): boolean {
	const { nodeMap } = ctx;
	const places = recordPlacesOf(node, nodeMap);
	if (places === undefined) return false;
	output.push(emitRecordHandle(node, kindEntries, ctx, places));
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
	return hoist === undefined ? expr : `hoistRead(${expr}, ${hoistReader([...hoist.readers.slice(0, hoist.itemsAt).map(hop), ...(hoist.itemsHop === undefined ? [] : [hoist.itemsHop])], 'RecordHandle')}, ${hoist.list})`;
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

function handleAccessorBody(accessor: AccessorSlot, places: RecordPlaces, nodeMap: NodeMap, isInterior: boolean): string {
	const hop = ({ accessor: reader, node }: HoistReader): string => {
		const wrapperPlaces = recordPlacesOf(node, nodeMap);
		if (wrapperPlaces === undefined) throw new Error(`emitWrap: the wrapper '${node.kind}' has no record places`);
		return handleReadExpr(reader, wrapperPlaces);
	};
	const { slot, config } = accessor;
	return `return ${interiorReadExpr(isInterior, { name: slot.propertyName, required: config.required }, hoistedExpr(handleReadExpr(accessor, places), accessor.hoist, hop))}`;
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
	const wrapper = view.wrapper === undefined ? [] : [`const ${prefix}$wrapper: ListViewWrapper = ${view.wrapper};`];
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
		{ functions: separatorLines(view, prefix, (fallback) => `listSeparatorOf(this, ${fallback})`, 'object'), value: `${prefix}$separator` }
	);
}

function ownerListParts(view: ListViewPlan, owner: NonNullable<ListViewPlan['owner']>, places: RecordPlaces, prefix: string): HandleListParts {
	const parts = listSurface(
		view,
		prefix,
		listReadLines(prefix, owner.accessor, view.elements, listWrapperOf(view, prefix)),
		(key) => `listOption(listView.list, ${asciiJson(key)}, undefined)`,
		[
			`  const listView = ownerView(childSlot(node, ${cellArgs(placeIn(places, owner.storage))}, viewStored), ${asciiJson(view.count)}, (list) => hydrate(list, tree));`,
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

function emitRecordHandle(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>, kindEntries: readonly KindEnumEntry[], ctx: EmitWrapConfig, places: RecordPlaces): string {
	const { nodeMap } = ctx;
	const parsedType = declaredParsedType(node);
	const plan = seatPlanOf(node, ctx, kindEntries);
	const prefix = recordViewName(node.typeName);
	const functions: string[] = [];
	const member = (name: string, body: string, exported = ''): string => {
		const fn = `${prefix}$${name}`;
		functions.push(`${exported}function ${fn}(this: RecordHandle) {`, `  ${body};`, '}');
		return fn;
	};
	const isInterior = interiorOf(node) !== undefined;
	const accessors = accessorSlotsOf(node, kindEntries, nodeMap);
	const fields = accessors.map((accessor) => `    ${accessor.slot.propertyName}: ${member(accessor.slot.propertyName, handleAccessorBody(accessor, places, nodeMap, isInterior))},`);
	for (const accessor of accessors.filter(({ hoist }) => hoist !== undefined)) member(`${accessor.slot.propertyName}$native`, `return ${handleReadExpr(accessor, places)}`, 'export ');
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
	const trivia = triviaPositionsOf(node.kind, ctx);
	const stamp = envelopesOverList(node, nodeMap).length > 0 ? [] : typeStampLines(node, kindEntries);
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
		'    $allocation: positionAllocation(data),',
		`    $cache: ${list.cache},`,
		'    $_layout: data.$_layout,',
		...(isInterior ? ['    $verbatim: undefined as string | undefined,'] : []),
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
		'    $query: handleQuery,',
		'    $snapshot: data.$_layout === undefined ? undefined : handleSnapshot,',
		'    $engine: handleEngine,',
		UPDATE_MEMBER_LINE,
		WITH_EDITS_MEMBER_LINE,
		...list.tail,
		'    [Symbol.dispose]: handleDispose',
		'  };',
		receivedMembers('$with', ctx.settersOf(node.kind).map((name) => `${name}: W.${setterMember(name)}`)),
		triviaMembers(trivia),
		...(isInterior ? [`  node.$verbatim = opaqueTextOf(${['node', ...requiredTextWord(accessors, places)].join(', ')});`] : []),
		...presence,
		...list.after,
		`  return ${castToParsed('node', parsedType)};`,
		'}'
	].join('\n');
}

function requiredTextWord(accessors: readonly AccessorSlot[], places: RecordPlaces): readonly number[] {
	const required = accessors.map((accessor) => (accessor.config.required ? placeIn(places, accessor.slot.storageKey) : undefined)).find((place) => place !== undefined && !('bit' in place));
	return required === undefined ? [] : [required.word];
}

export class WrapEmitter implements CodegenEmitter<string> {
	readonly #ctx: EmitWrapConfig;
	readonly #kindEntries: readonly KindEnumEntry[];
	readonly #inlineKinds: readonly string[] | undefined;
	readonly #synthesizedKinds: ReadonlySet<string> | undefined;
	readonly #rootKind: string | undefined;
	readonly #views: string[] = [];
	readonly #viewKinds = new Set<string>();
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
		this.#rootKind = rootKind;
	}

	emitBranch(node: AuthoredCompound | AssembledAlias<AuthoredCompound>): void {
		this.#emitView(node);
	}

	emitSeparatedList(node: AssembledList | AssembledAlias<AssembledList>): void {
		this.#emitView(node);
	}

	#emitView(node: AuthoredCompound | AssembledList | AssembledAlias<AuthoredCompound | AssembledList>): void {
		if (wrap.view(this.#views, node, this.#kindEntries, this.#ctx)) this.#viewKinds.add(node.kind);
	}

	dispatchNode(kind: string, node: AssembledNode): void {
		const emission = classifyWrapEmission(kind, node, {
			kindEntries: this.#kindEntries,
			inlineKinds: this.#inlineKinds,
			synthesizedKinds: this.#synthesizedKinds
		});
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

	#hoistedKinds(nodes: readonly ViewedNode[]): HoistedKind[] {
		const kinds = new Map<string, HoistedKind>();
		for (const { entry, node } of nodes) {
			const known = kinds.get(node.typeName);
			if (known !== undefined) {
				known.entries.push(entry);
				continue;
			}
			const accessors = accessorSlotsOf(node, this.#kindEntries, this.#ctx.nodeMap).filter(({ hoist }) => hoist !== undefined);
			if (accessors.length > 0) kinds.set(node.typeName, { entries: [entry], typeName: node.typeName, accessors });
		}
		return [...kinds.values()];
	}

	#rootTreeLines(nodes: readonly ViewedNode[]): string[] {
		if (this.#rootKind === undefined) return [];
		const rootStamp = this.#ctx.nodeMap.nodes.get(this.#rootKind)?.kindEntry;
		const rootEntry = rootStamp === undefined ? undefined : kindEnumEntryOf(rootStamp, this.#kindEntries);
		if (rootEntry === undefined || !nodes.some(({ entry }) => entry.member === rootEntry.member)) {
			throw new Error(`emitWrap: root kind '${this.#rootKind}' has no view, so nothing names the wrapped root surface`);
		}
		this.#rootTreeTypeName = `${rootEntry.member}Tree`;
		this.#rootMember = rootEntry.member;
		const empty = this.#rootEmptyForm();
		return [
			'/** The root of a whole-source parse: what `engine.parse()` returns. */',
			`export type ${this.#rootTreeTypeName} = ${empty === undefined ? `T.ParsedByKindId[TSKindId.${rootEntry.member}]` : `${empty}.Parsed`} & ParsedRoot;`,
			''
		];
	}

	#rootEmptyForm(): string | undefined {
		return this.#rootKind === undefined ? undefined : emptyForms(this.#ctx).get(this.#rootKind)?.typeName;
	}

	finalize(): string {
		const { nodes } = viewedKinds(this.#ctx, this.#kindEntries, this.#viewKinds);
		const utils = [...WRAP_UTILS, ...(anyShapes(this.#ctx.nodeMap, this.#kindEntries) ? ['hasSlot'] : []), ...blankArmImports(this.#ctx.nodeMap), ...spelledReadImports(this.#ctx.nodeMap)];
		const lines: string[] = [
			GENERATED_HEADER,
			'',
			`import { ${utils.join(', ')} } from '@sittir/common/utils';`,
			`import type { ${WRAP_TYPES.join(', ')} } from '@sittir/common/utils';`,
			"import type { ParsedRoot } from '@sittir/common/engine';",
			"import type { AnyUntypedNode as _UntypedNode, NonEmptyArray, TwoOrMoreArray } from '@sittir/types';",
			"import { TSKindId } from '../kinds.js';",
			...(this.#rootEmptyForm() !== undefined ? [`import type { ${this.#rootEmptyForm()} } from '../types.js';`] : []),
			DELIMITER_IMPORT,
			"import type * as T from '../types-internal.js';",
			"import * as W from '../factories/with.js';",
			'',
			'export type ParsedOfData<D> = D extends { readonly $type: infer Id }',
			'  ? Id extends keyof T.ParsedByKindId',
			'    ? T.ParsedByKindId[Id]',
			'    : D',
			'  : D;',
			'const viewStored = (data: object, tree: TreeHandle): unknown => viewNode(data as _UntypedNode, tree);',
			'/** A stored value as an accessor returns it: a coordinate read `depth` levels down and viewed, a node viewed, anything else as it is. */',
			'export function hydrate<T>(value: T, tree: TreeHandle, depth?: number): ParsedOfData<T> {',
			'  return hydrateWith(value, tree, viewStored, depth) as ParsedOfData<T>;',
			'}',
			'function viewSlot<T>(view: RecordHandle, word: number, spellings?: Readonly<Record<string, string>>): ParsedOfData<T> {',
			'  return childSlot(view, word, viewStored, spellings) as ParsedOfData<T>;',
			'}',
			'function viewSlots<T>(view: RecordHandle, word: number, run: boolean): readonly ParsedOfData<T>[] {',
			'  return childItems(view, word, run, viewStored) as readonly ParsedOfData<T>[];',
			'}',
			''
		];
		for (const source of this.#views) lines.push(source, '');
		lines.push(...this.#builtViewExports(nodes));
		lines.push(
			'function viewRecord(data: RecordPosition, tree: TreeHandle): object | undefined {',
			'  switch (data.$type) {',
			...nodes.flatMap(({ entry, node }) => [`    case ${entry.id} /* ${node.typeName} */:`, `      return ${recordViewName(node.typeName)}(data, tree);`]),
			'  }',
			'  return undefined;',
			'}',
			'',
			...this.#rootTreeLines(nodes),
			"/** The node `data` is shown as: a record's view, or the view of a leaf's data. */"
		);
		if (this.#rootTreeTypeName !== undefined) {
			lines.push(
				`export function viewNode(data: _UntypedNode & { readonly $type: TSKindId.${this.#rootMember} } & ParsedRoot, tree: TreeHandle): ${this.#rootTreeTypeName};`
			);
		}
		lines.push(
			'export function viewNode<D extends _UntypedNode & { readonly $type: keyof T.ParsedByKindId }>(',
			'  data: D,',
			'  tree: TreeHandle',
			"): T.ParsedByKindId[D['$type'] & keyof T.ParsedByKindId] & Pick<D, Extract<keyof D, keyof ParsedRoot>>;",
			'export function viewNode(data: _UntypedNode, tree: TreeHandle): unknown;',
			'export function viewNode(data: _UntypedNode, tree: TreeHandle): unknown {',
			'  return inTreeEngine(tree, () => (isRecordPosition(data) ? (viewRecord(data, tree) ?? viewNode(rowData(data) as _UntypedNode, tree)) : viewInScope(data as NodeData)));',
			'}',
			''
		);
		return pruneUnusedImports(lines, ['Delimiter', 'NonEmptyArray', 'W', 'ParsedRoot', 'TwoOrMoreArray', ...WRAP_TYPES, ...utils]).join('\n');
	}

	#builtViewExports(nodes: readonly ViewedNode[]): string[] {
		const shown = new Map(nodes.map(({ entry, node }) => [entry.id, recordViewName(node.typeName)]));
		const built = [...this.#ctx.builtViews()];
		for (const [kindId, name] of built) {
			if (shown.get(kindId) !== name) throw new Error(`records/build.ts shows kind ${kindId} with ${name}, and records/views.ts with ${shown.get(kindId) ?? 'nothing'}`);
		}
		const names = [...new Set(built.map(([, name]) => name))].sort();
		return names.length === 0 ? [] : [`export { ${names.join(', ')} };`, ''];
	}

	finalizeRead(): string {
		const { nodes, leaves } = viewedKinds(this.#ctx, this.#kindEntries, this.#viewKinds);
		const hoisted = this.#hoistedKinds(nodes);
		const natives = hoisted.flatMap(({ typeName, accessors }) => accessors.map(({ slot }) => nativeReaderName(recordViewName(typeName), slot.propertyName)));
		const values = ['ERROR_KIND_ID', 'errorView', 'interiorLeafView', 'leafView'];
		const lines = [
			GENERATED_HEADER,
			'',
			`import { ${values.join(', ')} } from '@sittir/common/utils';`,
			"import type { EngineHandle, NodeData, ObjectLink } from '@sittir/common/utils';",
			"import type { NativeSlotReader } from '@sittir/types';",
			...(natives.length === 0 ? [] : [`import { ${natives.join(', ')} } from './views.js';`]),
			"import { KIND_NAMES } from '../types.js';",
			'',
			"export * from './build.js';",
			"export { viewNode as viewRead } from './views.js';",
			'',
			...viewSwitchLines('view', VIEW_PARAMETERS, leafViewCalls(leaves), 'an arena engine cannot view or build from read data, here a node of kind ${KIND_NAMES.get(data.$type) ?? data.$type}: parse the source with engine.parse'),
			'',
			...nativeSlotLines(hoisted, (typeName, { slot }) => `${nativeReaderName(recordViewName(typeName), slot.propertyName)} as NativeSlotReader`),
			''
		];
		return pruneUnusedImports(lines, values).join('\n');
	}

	finalizeObjectRead(): string {
		const { nodes } = viewedKinds(this.#ctx, this.#kindEntries, this.#viewKinds);
		const hoisted = this.#hoistedKinds(nodes);
		const values = ['inTreeEngine', 'storedSlotRead', 'viewInScope'];
		const lines = [
			GENERATED_HEADER,
			'',
			`import { ${values.join(', ')} } from '@sittir/common/utils';`,
			"import type { NodeData, TreeHandle } from '@sittir/common/utils';",
			"import type { NativeSlotReader } from '@sittir/types';",
			'',
			"export * from './build.js';",
			"export { viewNode as view } from './views.js';",
			'',
			'export function viewRead(data: object, tree: TreeHandle): unknown {',
			'  return inTreeEngine(tree, () => viewInScope(data as NodeData));',
			'}',
			'',
			...hoisted.flatMap(({ typeName, accessors }) =>
				accessors.flatMap(({ slot }) => [
					`function ${nativeReaderName(objectPrefix(typeName), slot.propertyName)}(this: object) {`,
					`  return storedSlotRead(this, ${asciiJson(slot.propertyName)}, ${asciiJson(slot.storageKey)});`,
					'}'
				])
			),
			'',
			...nativeSlotLines(hoisted, (typeName, { slot }) => nativeReaderName(objectPrefix(typeName), slot.propertyName)),
			''
		];
		return pruneUnusedImports(lines, values).join('\n');
	}
}

interface HoistedKind {
	readonly entries: KindEnumEntry[];
	readonly typeName: string;
	readonly accessors: readonly AccessorSlot[];
}


const objectPrefix = (typeName: string): string => `object${typeName}`;

const nativeReaderName = (prefix: string, accessor: string): string => `${prefix}$${accessor}$native`;

function nativeSlotLines(kinds: readonly HoistedKind[], reader: (typeName: string, accessor: AccessorSlot) => string): string[] {
	if (kinds.length === 0) return ['export function nativeSlot(_kind: number, _accessor: string): NativeSlotReader | undefined {', '  return undefined;', '}'];
	return [
		'export function nativeSlot(kind: number, accessor: string): NativeSlotReader | undefined {',
		'  switch (kind) {',
		...kinds.flatMap(({ entries, typeName, accessors }) => [
			...entries.map(({ id }) => `    case ${id} /* ${typeName} */:`),
			'      switch (accessor) {',
			...accessors.flatMap((accessor) => [`        case ${asciiJson(accessor.slot.propertyName)}:`, `          return ${reader(typeName, accessor)};`]),
			'      }',
			'      return undefined;'
		]),
		'  }',
		'  return undefined;',
		'}'
	];
}

const WRAP_TYPES = ['ListViewWrapper', 'NodeData', 'Received', 'RecordHandle', 'RecordPosition', 'TreeHandle'];

const WRAP_UTILS = [
	'RECEIVER',
	'SELF',
	'LIST_METHODS',
	'childItems',
	'childSlot',
	'currentHandle',
	'viewInScope',
	'groupField',
	'handleDispose',
	'handleEngine',
	'handleQuery',
	'handleRender',
	'handleSave',
	'handleSnapshot',
	'handleToString',
	'handleUpdate',
	'handleWithEdits',
	'hoistElements',
	'hoistRead',
	'hoistThrough',
	'holdReadItems',
	'hydrateWith',
	'inTreeEngine',
	'isRecordPosition',
	'listItems',
	'listIterator',
	'listOption',
	'listSeparatorOf',
	'nodeEquals',
	'opaqueTextOf',
	'ownerElements',
	'ownerView',
	'positionAllocation',
	'readInterior',
	'receiverOf',
	'recordCount',
	'recordDelimiter',
	'recordFlag',
	'recordLength',
	'recordPresent',
	'refuseJSON',
	'rowData',
	'triviaInner',
	'triviaLeading',
	'triviaTrailing',
	'triviaWith'
];
