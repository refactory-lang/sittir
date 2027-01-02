import { readFileSync, existsSync } from 'node:fs';
import { ERROR_KIND_ID } from '@semmetree/model/error-kind';
import type { Seat } from '@semmetree/model/node-model-members';
import { join } from 'node:path';
import {
	NO_REPARSE_HOSTS,
	applyHost,
	createEngine,
	detachCoordinates,
	dumpMetrics,
	hostTemplateFor,
	type HostOptions,
	type HostedText,
	type ReparseHosts
} from '@semmetree/common';
import {
	coordinateOf,
	hydrateTriviaEntry,
	isLeafLiteral,
	listSeparatorOf,
	readStored,
	storedSlotRead,
	slotValuesOf as readSlotValues,
	storedSlotValues as readStoredSlotValues,
	spelledMember,
	writtenSides,
	type RefusedSlot
} from '@semmetree/common/utils';
import { scopeBuilders } from '@semmetree/common/engine';
import {
	carryRoute,
	detachCoordinate,
	holdsSlots,
	holdTree,
	holdTreeOn,
	layoutOf,
	sideOf,
	sidesOf,
	nodeText,
	spanOf,
	sourceTextOf,
	treeTokenOf,
	type KindView,
	type TreeToken
} from '@semmetree/common/utils';
import {
	isNode,
	treeOf,
	type TriviaSideName,
	isCoordinate,
	metricsEnabled,
	mapTriviaEntries,
	projectInterior,
	isDataKey,
	isStorageKey,
	type TokenInterior
} from '@semmetree/common/utils';
import type * as TS from 'web-tree-sitter';
import type { DisplayFamilies } from './display-families.ts';

import type { AnyUntypedNode, CreateEngineOptions, Engine, EngineDiagnostics, Language, LanguageAPI, NativeLanguageEngine, NodeLayout, NodeStorage, NodeTrivia, ParseOptions, PortableSurface, PortableLanguageAPI, NodeCoordinate, QuerySlotEntry, QuerySlots, TriviaEntry } from '@semmetree/types';
import type { TriviaSides } from '@semmetree/common';
import { currentHandle, hydrateWith, inTreeEngine, isRecordPosition, type NodeData, type TreeHandle, type ViewNode } from '@semmetree/common/utils';
import { invoke, load } from '../codegen-surface.ts';
import { languageByName } from '../languages.ts';
import {
	importGrammarModule,
	requireGrammarModule,
	type FactoryEntry,
	type Hydrate
} from '../grammar-internals.ts';
import { readableEntries, resolvedModelNodes } from '@semmetree/codegen/bindings';
import type { NodeModelRecord } from '@semmetree/model/node-model';
import { onlyPathOf, slotClaimsOf } from '@semmetree/model/portable-unread';
import { REPO_ROOT, assertGrammar, grammarPackage, grammarPackageDir, isGrammar, nodeModelPath, readPortableReadTable, readPortableTable, semmetreeDirOf } from '@semmetree/codegen/grammars';
import { NODE_MODEL_FILE } from '@semmetree/model/grammars';
import type { CodegenSurface, ParserLanguage, FactorySlotMeta } from '../codegen-surface.ts';
import type { PolymorphVariantMap, FactoryShape, DelimiterFacetRole } from '@semmetree/model/node-model-members';
import { slotKindsOf } from '@semmetree/model/node-model-read';
import { storageKeyOf } from '@semmetree/model/node-map';

const { errorNodesOf, languageAt, languageOf, treeParser }: Pick<CodegenSurface['engineLoader'], 'errorNodesOf' | 'languageAt' | 'languageOf' | 'treeParser'> = await load('engineLoader');
const { assertNativeBinaryFresh, hostBinaryFreshnessFor } = await load('nativeBinaryFreshness');
const { factorySlotMetaOf } = await load('nodeModelRead');

type SlotArity = 'one' | 'many';
type SlotOrigin = 'field' | 'kind';
interface SlotModel {
	readonly name: string;
	readonly key: string;
	readonly storageKey: string;
	readonly arity: SlotArity;
	readonly origin: SlotOrigin;
}
function createNamedSlotModel(name: string, key: string, arity: SlotArity): SlotModel {
	return { name, key, storageKey: `_${name}`, arity, origin: 'field' };
}

export { loadCorpusEntries, parseCorpus, type CorpusEntry } from '@semmetree/codegen/corpus';

export type TSNode = TS.Node;




export { errorNodesOf, languageAt, languageOf, treeParser };

export const parseHoldsError = (root: { readonly $errors: readonly unknown[] }): boolean => root.$errors.length > 0;
export type { ParsedTree, ParserLanguage, TreeParser } from '../codegen-surface.ts';

export type NativeEngine = Engine<LanguageAPI>;

export type ValidationRenderOptions = NonNullable<CreateEngineOptions<LanguageAPI>['render']>;

/**
 * The grammar's own native engine, under the grammar-generic `Engine`. It takes
 * render options untyped, so a tool can hand a tree's inferred layer
 * (`TreeHandle.options`) to a render of data detached from that tree; the
 * generic `Engine` types render options as `never`.
 */
export async function nativeLanguageEngineOf(grammar: string): Promise<NativeLanguageEngine<LanguageAPI>> {
	return (await (await languageByName(grammar)).load()).createNative();
}

export type FixtureReplay = (input: AnyUntypedNode, styled: string) => string;

export async function fixtureReplayOf(grammar: string): Promise<FixtureReplay> {
	const native = await nativeLanguageEngineOf(grammar);
	let adopted: string | undefined;
	return (input, styled) => {
		if (styled !== adopted) {
			native.parseTree(styled, { adoptStyle: true });
			adopted = styled;
		}
		return native.render(input).toString();
	};
}

export function kindViewOf(engine: NativeEngine): KindView {
	return {
		isWrapper: (kindId) => engine.trivia.rebuildWrappers.has(kindId)
	};
}

const cachedNativeEngines = new Map<
	string,
	{ engine: Promise<NativeEngine>; binaryMtimeMs: number; profile?: EngineDiagnostics['buildProfile'] }
>();

const NODE_STORAGES: readonly NodeStorage[] = ['object', 'arena'];

export function parseNodeStorage(value: string): NodeStorage {
	const storage = NODE_STORAGES.find((known) => known === value);
	if (storage === undefined) throw new Error(`node storage '${value}' is none of ${NODE_STORAGES.join(', ')}`);
	return storage;
}

let validationNodeStorage: NodeStorage = 'object';

export function useValidationNodeStorage(storage: NodeStorage): void {
	if (storage === validationNodeStorage) return;
	if (cachedNativeEngines.size > 0) {
		throw new Error(`validation reads trees as '${validationNodeStorage}' storage already; choose '${storage}' before the first engine loads`);
	}
	validationNodeStorage = storage;
}

export function validationStorage(): NodeStorage {
	return validationNodeStorage;
}

export function unvalidatedBuild(profile: EngineDiagnostics['buildProfile']): string | undefined {
	if (profile === 'release' || profile === 'gate') return undefined;
	return profile === undefined ? 'an unstamped build' : `a ${profile} build`;
}

function releaseEngine<E extends { readonly diagnostics: Pick<EngineDiagnostics, 'buildProfile'>; dispose(): void }>(grammar: string, engine: E): E {
	const build = unvalidatedBuild(engine.diagnostics.buildProfile);
	if (build !== undefined && process.env.SMTREE_ALLOW_DEBUG_VALIDATE !== '1') {
		engine.dispose();
		throw new Error(
			`Native engine for '${grammar}' is ${build}; validation takes a release or gate build. ` +
				`Rebuild it (\`gen\` without --native-debug), or set SMTREE_ALLOW_DEBUG_VALIDATE=1 to override.`
		);
	}
	return engine;
}

export function parseRenderOptions(value: string): ValidationRenderOptions {
	let parsed: unknown;
	try {
		parsed = JSON.parse(value);
	} catch (cause) {
		throw new Error(`render options '${value}' are not JSON`, { cause });
	}
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error(`render options '${value}' are not an object`);
	return parsed as ValidationRenderOptions;
}

let validationRender: ValidationRenderOptions | undefined;

export function useValidationRenderOptions(render: ValidationRenderOptions | undefined): void {
	if (render === validationRender) return;
	if (cachedNativeEngines.size > 0) {
		throw new Error('validation renders with its first options already; choose render options before the first engine loads');
	}
	validationRender = render;
}

async function createNativeEngine(grammar: string, nodeStorage: NodeStorage): Promise<NativeEngine> {
	return releaseEngine(grammar, await createEngine(await languageByName(grammar), { verifyStructure: 'runtime', nodeStorage, render: validationRender }));
}

export async function storageEngineOf(grammar: string, nodeStorage: NodeStorage): Promise<NativeEngine> {
	assertNativeBinaryFresh(REPO_ROOT, grammar);
	return releaseEngine(grammar, await createEngine(await languageByName(grammar), { nodeStorage }));
}

export async function createStrictNativeEngine(grammar: string): Promise<Engine<LanguageAPI, 'strict'>> {
	return releaseEngine(grammar, await createEngine(await languageByName(grammar), { api: 'strict', verifyStructure: 'runtime', nodeStorage: validationNodeStorage, render: validationRender }));
}

export async function createPortableNativeEngine(grammar: string): Promise<PortableSurface<PortableLanguageAPI>> {
	const language = (await languageByName(grammar)) as Language<PortableLanguageAPI>;
	return createEngine(language, { api: 'portable', verifyStructure: 'runtime', nodeStorage: validationNodeStorage, render: validationRender });
}

export async function disposeNativeEngines(): Promise<void> {
	const loading = [...cachedNativeEngines.values()].map((entry) => entry.engine);
	cachedNativeEngines.clear();
	for (const settled of await Promise.allSettled(loading)) if (settled.status === 'fulfilled') settled.value.dispose();
}

export function loadNativeEngine(grammar: string): Promise<NativeEngine> {
	return cachedNativeEngine(grammar, grammar);
}

export function loadAdoptingEngine(grammar: string): Promise<NativeEngine> {
	return cachedNativeEngine(grammar, `${grammar} adopting`);
}

export function loadObjectEngine(grammar: string): Promise<NativeEngine> {
	return cachedNativeEngine(grammar, `${grammar} object`, 'object');
}

function cachedNativeEngine(grammar: string, key: string, nodeStorage = validationNodeStorage): Promise<NativeEngine> {
	const binaries = hostBinaryFreshnessFor(REPO_ROOT, grammar);
	const binaryMtimeMs = binaries.length > 0 ? Math.max(...binaries.map((b) => b.binaryMtimeMs)) : 0;

	const cached = cachedNativeEngines.get(key);
	if (cached) {
		if (cached.binaryMtimeMs !== binaryMtimeMs) {
			return Promise.reject(
				new Error(
					`Native engine for '${grammar}' was rebuilt after this process loaded it — ` +
						`napi modules cannot be reloaded in-process. Re-run the command in a fresh process.`
				)
			);
		}
		return cached.engine;
	}

	assertNativeBinaryFresh(REPO_ROOT, grammar);

	const engine = createNativeEngine(grammar, nodeStorage);
	const entry: NonNullable<ReturnType<typeof cachedNativeEngines.get>> = { engine, binaryMtimeMs };
	cachedNativeEngines.set(key, entry);
	engine.then(
		(loaded) => {
			entry.profile = loaded.diagnostics.buildProfile;
		},
		() => cachedNativeEngines.delete(key)
	);
	return engine;
}

export async function loadNativeRender(grammar: string): Promise<(node: AnyUntypedNode) => string> {
	const engine = await loadNativeEngine(grammar);
	return (node) => engine.render(node).toString();
}

export function cachedNativeEngineProfile(grammar: string): EngineDiagnostics['buildProfile'] {
	return cachedNativeEngines.get(grammar)?.profile;
}

export function readNativeTree(
	engine: NativeEngine,
	source: string,
	options?: ParseOptions
): { root: AnyUntypedNode; tree: TreeHandle } {
	return engine.diagnostics.parseAndRead(source, options) as { root: AnyUntypedNode; tree: TreeHandle };
}

export function parseNativeTree(engine: NativeEngine, source: string, options?: ParseOptions): TreeHandle {
	return engine.diagnostics.parseTree(source, options) as TreeHandle;
}

export function readRoot(engine: NativeEngine, readNode: (tree: TreeHandle, coordinate?: NodeCoordinate, depth?: number) => unknown, source: string, options?: ParseOptions): { readonly tree: TreeHandle; readonly readable: boolean; readonly root: (depth?: number) => unknown } & Disposable {
	if (validationStorage() === 'arena') {
		const root = engine.parse(source, options) as object;
		return { tree: treeOf(root)!, readable: true, root: () => root, [Symbol.dispose]: () => disposeBuilt(root) };
	}
	const tree = parseNativeTree(engine, source, options);
	return { tree, readable: tree.read !== undefined, root: (depth) => readNode(tree, undefined, depth), [Symbol.dispose]: () => {} };
}

export async function buildReadHandle(grammar: string, source: string): Promise<TreeHandle> {
	return parseNativeTree(await loadNativeEngine(grammar), source);
}

export function nativeNodeIsKind(
	d: AnyUntypedNode,
	kind: string,
	kindNameFromId: ((id: number) => string | undefined) | undefined
): boolean {
	return (kindNameFromId?.(d.$type) ?? String(d.$type)) === kind;
}

export interface WrappedCandidate {
	readonly node: TypedNode;
	readonly span: { start: number; end: number } | undefined;
}

export function wrappedNodesOfKind(
	root: unknown,
	accessorOf: SlotAccessorOf,
	kind: string,
	kindNameFromId: ((id: number) => string | undefined) | undefined
): WrappedCandidate[] {
	const found: WrappedCandidate[] = [];
	const visit = (node: TypedNode): void => {
		if (nativeNodeIsKind(node as unknown as AnyUntypedNode, kind, kindNameFromId)) found.push({ node, span: spanOf(node) });
		const sides = sidesOf(node);
		if (sides === undefined) return;
		for (const entries of [sides.leading, sides.trailing, sides.inner]) {
			for (const entry of entries ?? []) if (typeof entry === 'object') walkWrappedTree(hydrateTriviaEntry(entry), accessorOf, visit);
		}
	};
	walkWrappedTree(root, accessorOf, visit);
	return found;
}

export function findWrappedNode(
	root: unknown,
	accessorOf: SlotAccessorOf,
	kind: string,
	kindNameFromId: ((id: number) => string | undefined) | undefined,
	span?: { readonly start: number; readonly end: number }
): TypedNode | undefined {
	return wrappedNodesOfKind(root, accessorOf, kind, kindNameFromId).find(
		(candidate) => span === undefined || (candidate.span?.start === span.start && candidate.span?.end === span.end)
	)?.node;
}

function nodeType(node: TS.Node): string {
	return node.type;
}

export function findFirst(
	node: TS.Node,
	kind: string,
	kindOf: (node: TS.Node) => string = nodeType
): TS.Node | null {
	if (kindOf(node) === kind && node.isNamed) return node;
	for (const child of node.children) {
		const found = findFirst(child, kind, kindOf);
		if (found) return found;
	}
	return null;
}

export function findSpanNode(
	root: TS.Node,
	startIndex: number,
	endIndex: number,
	kind: string,
	storageKindOf?: (id: number) => string | undefined
): TS.Node | null {
	const spanned: TS.Node[] = [];
	const visit = (node: TS.Node): void => {
		if (node.startIndex === startIndex && node.endIndex === endIndex) spanned.push(node);
		for (let i = 0; i < node.childCount; i++) {
			const child = node.child(i);
			if (child !== null && child.startIndex <= startIndex && child.endIndex >= endIndex) visit(child);
		}
	};
	visit(root);
	return (
		spanned.find((node) => node.type === kind) ??
		spanned.find((node) => storageKindOf?.(node.grammarId) === kind) ??
		spanned.find((node) => node.grammarType === kind) ??
		spanned[0] ??
		null
	);
}

export function collectKinds(node: TS.Node, kindOf: (node: TS.Node) => string = nodeType): Set<string> {
	const kinds = new Set<string>();

	function walk(n: TS.Node) {
		if (n.isNamed) kinds.add(kindOf(n));
		for (const child of n.children) walk(child);
	}
	walk(node);
	return kinds;
}

export function buildKindToSupertypes(
	rawEntries: readonly { type: string; subtypes?: readonly { type: string }[] }[],
	modelSubtypes: Readonly<Record<string, readonly string[]>>
): Map<string, string[]> {
	const result = new Map<string, string[]>();
	const add = (member: string, supertype: string): void => {
		const existing = result.get(member) ?? [];
		if (!existing.includes(supertype)) existing.push(supertype);
		result.set(member, existing);
	};
	for (const entry of rawEntries) for (const sub of entry.subtypes ?? []) add(sub.type, entry.type);
	for (const [supertype, members] of Object.entries(modelSubtypes)) for (const member of members) add(member, supertype);
	return result;
}

export type WrapForReparseResult = HostedText;

const reparseHostsCache = new Map<string, ReparseHosts>();

export async function loadReparseHosts(grammar: string): Promise<ReparseHosts> {
	const cached = reparseHostsCache.get(grammar);
	if (cached !== undefined) return cached;
	const { reparseHosts: loaded } = await requireNodeModel(grammar);
	reparseHostsCache.set(grammar, loaded);
	return loaded;
}

export function setDerivedReparseHosts(grammar: string, derived: Readonly<Record<string, string>>): void {
	const declared = reparseHostsCache.get(grammar);
	if (declared === undefined) throw new Error(`reparse hosts for '${grammar}' are not loaded; await loadReparseHosts('${grammar}') first`);
	reparseHostsCache.set(grammar, { ...declared, hosts: { ...derived, ...declared.hosts } });
}

export function wrapForReparse(
	rendered: string,
	kind: string,
	grammar: string,
	kindToSupertypes: Map<string, string[]>,
	opts?: HostOptions
): WrapForReparseResult | null {
	const hosts = reparseHostsCache.get(grammar);
	if (hosts === undefined)
		throw new Error(`reparse hosts for '${grammar}' are not loaded; await loadReparseHosts('${grammar}') first`);
	const template = hostTemplateFor(kind, hosts, kindToSupertypes, opts);
	return template === undefined ? null : applyHost(template, rendered, opts?.parse);
}

export async function upstreamLanguageOf(grammar: string): Promise<ParserLanguage> {
	const { upstreamLanguageOf: ofPackage } = await load('generatedMetadata');
	return ofPackage(grammarPackage(assertGrammar(grammar)));
}

export function readersOver(records: { viewNode(data: unknown, tree: TreeHandle): unknown }, objects: { readonly viewNode: ViewNode }): { readonly read: (tree: TreeHandle, coordinate?: NodeCoordinate, depth?: number) => unknown; readonly hydrate: Hydrate } {
	const viewPlain = (data: NodeData): unknown => {
		const handle = currentHandle();
		if (handle === undefined || handle.arena !== undefined) throw new Error('viewPlain: only an object engine views plain read data; read an arena engine through engine.parse');
		Object.assign(handle, { view: objects.viewNode });
		return objects.viewNode(data, handle, null);
	};
	const view = (data: object, tree: TreeHandle): unknown => (isRecordPosition(data) ? records.viewNode(data, tree) : inTreeEngine(tree, () => viewPlain(data as NodeData)));
	const hydrate = ((value: unknown, tree: TreeHandle, depth?: number) => hydrateWith(value, tree, view, depth)) as Hydrate;
	const read = (tree: TreeHandle, coordinate?: NodeCoordinate, depth?: number): unknown => {
		if (coordinate !== undefined) return hydrate(coordinate, tree, depth);
		if (tree.read === undefined) throw new Error('readNodeOf: the tree has no native read');
		return view(tree.read(0, depth) as object, tree);
	};
	return { read, hydrate };
}

async function readersOf(grammar: string): Promise<ReturnType<typeof readersOver>> {
	const [records, objects] = await Promise.all([requireGrammarModule(grammar, 'records/views.ts'), requireGrammarModule(grammar, 'objects/views.ts')]);
	return readersOver(records, objects);
}

/** The grammar's viewed read: the root (or the node a coordinate names) read `depth` levels down (one when absent) and viewed. */
export async function readNodeOf(grammar: string): Promise<(tree: TreeHandle, coordinate?: NodeCoordinate, depth?: number) => unknown> {
	return (await readersOf(grammar)).read;
}

export async function hydrateOf(grammar: string): Promise<Hydrate> {
	return (await readersOf(grammar)).hydrate;
}

export type SeatTable = Record<string, Record<string, Record<string, Seat>>>;

export interface LoadedNodeModel {
	readonly displayUnions: DisplayFamilies;
	readonly root: string | undefined;
	readonly irKeys: Record<string, string>;
	readonly modelTypes: Record<string, string>;
	readonly typeNames: Record<string, string>;
	readonly renamedFrom: Record<string, string>;
	readonly splitFrom: Record<string, string>;
	readonly variantOf: Record<string, string>;
	readonly leafPatterns: Record<string, RegExp>;
	readonly hoistedKinds: ReadonlySet<string>;
	readonly unitKinds: ReadonlySet<string>;
	readonly seats: SeatTable;
	readonly slotKinds: Record<string, Record<string, readonly string[]>>;
	readonly slotNames: Record<string, readonly string[]>;
	readonly slotStorage: Record<string, Record<string, string>>;
	/** Each kind's slots by storage key, to the accessor that reads it; a kind with no slots maps to `{}`. */
	readonly slotAccessors: Record<string, Record<string, string>>;
	readonly derivedSlots: Record<string, ReadonlySet<string>>;
	readonly factoryShapes: Record<string, FactoryShape>;
	readonly rawFactoryNames: Record<string, string>;
	readonly coercers: Record<string, string>;
	readonly tokenInteriors: Readonly<Record<string, TokenInterior>>;
	readonly reparseHosts: ReparseHosts;
	readonly factoryFields: Record<string, readonly string[]>;
	readonly factorySlots: Record<string, Record<string, FactorySlotMeta>>;
	readonly fieldAliasMap: Record<string, Record<string, string>>;
	readonly polymorphVariants: PolymorphVariantMap;
	readonly builderPaths: Readonly<Record<string, readonly string[]>>;
	readonly builderPathAlternates: Readonly<Record<string, readonly (readonly string[])[]>>;
	readonly subtypes: Record<string, readonly string[]>;
	readonly slotRequired: Record<string, Record<string, boolean>>;
	readonly slotMultiple: Record<string, Record<string, boolean>>;
	readonly slotDefaults: Record<string, Record<string, string>>;
	readonly slotsRefusingBare: Record<string, Record<string, readonly string[]>>;
	readonly bareAccepts: Record<string, readonly string[]>;
	readonly textLeavesThrough: Record<string, readonly string[]>;
	readonly forwardsTo: Record<string, string>;
	readonly forwardsArguments: ReadonlySet<string>;
	readonly listDefaults: Record<string, string>;
	readonly listElementKinds: Record<string, readonly string[]>;
	/** Each list kind whose separator is chosen per instance, with the separators it may hold. */
	readonly listSeparators: Record<string, readonly string[]>;
	readonly fullForms: Record<string, ModelFullForm>;
	readonly delimiterTokens: ReadonlySet<string>;
	readonly delimiterFacets: Record<string, Readonly<Record<string, DelimiterFacet>>>;
	readonly flagTokens: Record<string, FlagTokens>;
	readonly leafKinds: ReadonlySet<string>;
	readonly admitsOnlyWhitespace: ReadonlySet<string>;
	/** Whether a node is a relaxed keyword or a fixed name of the word, which reads as its display kind. */
	readonly relaxes: (node: { readonly type: string; readonly text: string }) => boolean;
	readonly folds: ReadonlyMap<string, readonly string[]>;
	readonly foldedKindIds: ReadonlyMap<string, number>;
	readonly besideSourceKindIds: ReadonlySet<number>;
}

export interface FlagTokens {
	readonly anon: ReadonlySet<string>;
	readonly named: ReadonlySet<string>;
}

export interface ModelFullForm {
	readonly open: { readonly texts: readonly string[] };
	readonly close: { readonly texts: readonly string[] };
}

export function relaxesOf(relaxedKeywords: Readonly<Record<string, readonly string[]>>): (node: { readonly type: string; readonly text: string }) => boolean {
	return (node) => relaxedKeywords[node.type]?.includes(node.text) ?? false;
}

const EMPTY_NODE_MODEL: LoadedNodeModel = {
	displayUnions: {},
	root: undefined,
	irKeys: {},
	modelTypes: {},
	typeNames: {},
	renamedFrom: {},
	splitFrom: {},
	variantOf: {},
	leafPatterns: {},
	hoistedKinds: new Set(),
	unitKinds: new Set(),
	seats: {},
	slotKinds: {},
	slotNames: {},
	slotStorage: {},
	slotAccessors: {},
	derivedSlots: {},
	factoryShapes: {},
	rawFactoryNames: {},
	coercers: {},
	tokenInteriors: {},
	reparseHosts: NO_REPARSE_HOSTS,
	factoryFields: {},
	factorySlots: {},
	fieldAliasMap: {},
	polymorphVariants: {},
	builderPaths: {},
	builderPathAlternates: {},
	subtypes: {},
	slotRequired: {},
	slotMultiple: {},
	slotDefaults: {},
	slotsRefusingBare: {},
	bareAccepts: {},
	textLeavesThrough: {},
	forwardsTo: {},
	forwardsArguments: new Set(),
	listDefaults: {},
	listElementKinds: {},
	listSeparators: {},
	fullForms: {},
	delimiterTokens: new Set(),
	delimiterFacets: {},
	flagTokens: {},
	leafKinds: new Set(),
	admitsOnlyWhitespace: new Set(),
	relaxes: () => false,
	folds: new Map(),
	foldedKindIds: new Map(),
	besideSourceKindIds: new Set()
};

export function readNodeModelFile(grammar: string): string | undefined {
	try {
		return readFileSync(nodeModelPath(grammar, NODE_MODEL_FILE), 'utf-8');
	} catch {
		return undefined;
	}
}

function regexOfLiteral(literal: string): RegExp {
	const end = literal.lastIndexOf('/');
	return new RegExp(literal.slice(1, end), literal.slice(end + 1));
}

export interface DelimiterFacet {
	readonly role: DelimiterFacetRole;
	readonly accessor: string;
	readonly spellings?: Readonly<Record<string, string>>;
}

export interface DelimiterSpelling {
	readonly interior: TokenInterior;
	readonly facets: Readonly<Record<string, DelimiterFacet>>;
}

export async function loadPathReader(grammar: string): Promise<((node: { readonly $type: number }) => string | undefined) | undefined> {
	const table = readPortableReadTable(assertGrammar(grammar));
	if (table === undefined) return undefined;
	const paths = await requireGrammarModule(grammar, 'portable/paths.ts');
	return (node) => {
		const pathOf = paths[`pathOf${node.$type}`];
		return pathOf === undefined ? onlyPathOf(slotClaimsOf(readableEntries(table.entries[node.$type] ?? []))) : pathOf(node);
	};
}

export async function loadDelimiterSpellings(grammar: string): Promise<Readonly<Record<string, DelimiterSpelling>>> {
	const { delimiterFacets, tokenInteriors: interiors } = await requireNodeModel(grammar);
	const table = readPortableTable(grammar);
	const kindIdFromName = await loadKindIdFromName(grammar);
	const spelled = (kind: string, facets: Readonly<Record<string, DelimiterFacet>>): Readonly<Record<string, DelimiterFacet>> => {
		const token = table?.delimiters?.[kindIdFromName(kind)];
		return Object.fromEntries(
			Object.entries(facets).map(([name, facet]) => {
				const spellings = token?.spellings?.[facet.accessor];
				return [name, spellings === undefined ? facet : { ...facet, spellings }] as const;
			})
		);
	};
	return Object.fromEntries(
		Object.entries(delimiterFacets).flatMap(([kind, facets]) => (interiors[kind] === undefined ? [] : [[kind, { interior: interiors[kind]!, facets: spelled(kind, facets) }] as const]))
	);
}

export async function loadFlagTokens(grammar: string): Promise<Readonly<Record<string, FlagTokens>>> {
	return (await loadNodeModel(grammar)).flagTokens;
}

export function sameSpelledMeaning(left: string, right: string, kind: string, spelling: DelimiterSpelling): boolean {
	const a = projectInterior(left, spelling.interior, kind);
	const b = projectInterior(right, spelling.interior, kind);
	return Object.entries(spelling.facets).every(([name, { role, spellings }]) => {
		if (role === 'content') return a[name] === b[name];
		if (role !== 'input') return true;
		return spelledMember(a[name], spellings) === spelledMember(b[name], spellings);
	});
}

export async function loadNodeModel(grammar: string): Promise<LoadedNodeModel> {
	const raw = readNodeModelFile(grammar);
	return raw === undefined ? EMPTY_NODE_MODEL : parseNodeModel(raw);
}

async function requireNodeModel(grammar: string): Promise<LoadedNodeModel> {
	if (readNodeModelFile(grammar) === undefined) throw new Error(`grammar '${grammar}' has no node model at ${nodeModelPath(grammar, NODE_MODEL_FILE)}`);
	return loadNodeModel(grammar);
}

export async function loadBuilders(grammar: string): Promise<Readonly<Record<string, FactoryEntry>>> {
	const module = await requireGrammarModule(grammar, 'factories/raw.ts');
	const { rawFactoryNames } = await requireNodeModel(grammar);
	return Object.fromEntries(
		Object.entries(rawFactoryNames).map(([kind, name]) => {
			const builder = module[name];
			if (builder === undefined) throw new Error(`grammar '${grammar}' src/factories/raw.ts has no export '${name}', the builder of '${kind}'`);
			return [kind, builder as FactoryEntry];
		})
	);
}

export async function loadCoercers(grammar: string): Promise<Readonly<Record<string, (...args: any[]) => unknown>>> {
	const module = await requireGrammarModule(grammar, 'factories/coerce.ts');
	const { coercers } = await loadNodeModel(grammar);
	return Object.fromEntries(
		Object.entries(coercers).map(([kind, name]) => {
			const coercer = module[name];
			if (typeof coercer !== 'function') throw new Error(`grammar '${grammar}' src/factories/coerce.ts has no export '${name}', the loose builder of '${kind}'`);
			return [kind, coercer as (...args: any[]) => unknown];
		})
	);
}

export async function loadBoundNameOf(grammar: string): Promise<(name: string) => string> {
	return invoke('bind', 'boundNameOf', (await loadNodeModel(grammar)).renamedFrom);
}

export function parseNodeModel(text: string): LoadedNodeModel {
	const model = JSON.parse(text) as NodeModelRecord;
	const nodes = resolvedModelNodes(model.nodes);
	const folded = new Set(nodes.flatMap((node) => (node.foldedKinds ?? []).filter((kind) => kind !== node.kind)));
	const renamedFrom: Record<string, string> = {};
	const splitFrom: Record<string, string> = {};
	const variantOf: Record<string, string> = {};
	const irKeys: Record<string, string> = {};
	const builderPaths: Record<string, readonly string[]> = {};
	const builderPathAlternates: Record<string, readonly (readonly string[])[]> = {};
	const modelTypes: Record<string, string> = {};
	const typeNames: Record<string, string> = {};
	const leafPatterns: Record<string, RegExp> = {};
	const hoistedKinds = new Set<string>();
	const unitKinds = new Set<string>();
	const leafKinds = new Set<string>();
	const admitsOnlyWhitespace = new Set<string>();
	const seats: SeatTable = {};
	const seatAt = (kind: string, slot: string, seat: Seat): void => {
		((seats[kind] ??= {})[slot] ??= {})[seat.kind] = seat;
	};
	const slotKinds: Record<string, Record<string, readonly string[]>> = {};
	const slotNames: Record<string, readonly string[]> = {};
	const slotStorage: Record<string, Record<string, string>> = {};
	const slotAccessors: Record<string, Record<string, string>> = {};
	const derivedSlots: Record<string, ReadonlySet<string>> = {};
	const factoryShapes: Record<string, FactoryShape> = {};
	const rawFactoryNames: Record<string, string> = {};
	const coercers: Record<string, string> = {};
	const tokenInteriors: Record<string, TokenInterior> = {};
	const factoryFields: Record<string, readonly string[]> = {};
	const subtypes: Record<string, readonly string[]> = {};
	const slotRequired: Record<string, Record<string, boolean>> = {};
	const slotMultiple: Record<string, Record<string, boolean>> = {};
	const slotDefaults: Record<string, Record<string, string>> = {};
	const slotsRefusingBare: Record<string, Record<string, readonly string[]>> = {};
	const bareAccepts: Record<string, readonly string[]> = {};
	const textLeavesThrough: Record<string, readonly string[]> = {};
	const forwardsTo: Record<string, string> = {};
	const forwardsArguments = new Set<string>();
	const listDefaults: Record<string, string> = {};
	const listElementKinds: Record<string, readonly string[]> = {};
	const listSeparators: Record<string, readonly string[]> = {};
	const fullForms: Record<string, ModelFullForm> = {};
	const delimiterTokens = new Set<string>();
	const delimiterFacets: Record<string, Readonly<Record<string, DelimiterFacet>>> = {};
	const flagTokens: Record<string, FlagTokens> = {};
	const factorySlots: Record<string, Record<string, FactorySlotMeta>> = {};
	const folds = new Map<string, readonly string[]>();
	const foldedKindIds = new Map<string, number>();
	const besideSourceKindIds = new Set<number>();
	for (const node of nodes) {
		if (node.standsBesideSource === true && node.kindId !== undefined) besideSourceKindIds.add(node.kindId);
		if (node.foldedKinds !== undefined) folds.set(node.kind, node.foldedKinds);
		if (node.kindId !== undefined && folded.has(node.kind)) foldedKindIds.set(node.kind, node.kindId);
		if (node.exported === true && node.irKey !== undefined) irKeys[node.kind] = node.irKey;
		if (node.builderPath !== undefined) builderPaths[node.kind] = node.builderPath;
		if (node.builderPathAlternates !== undefined) builderPathAlternates[node.kind] = node.builderPathAlternates;
		modelTypes[node.kind] = node.modelType;
		typeNames[node.kind] = node.typeName;
		if (node.renamedFrom !== undefined) renamedFrom[node.kind] = node.renamedFrom;
		if (node.splitFrom !== undefined) splitFrom[node.kind] = node.splitFrom;
		if (node.variantOf !== undefined) variantOf[node.kind] = node.variantOf;
		if ('leafPattern' in node && node.leafPattern !== undefined) leafPatterns[node.kind] = regexOfLiteral(node.leafPattern);
		if (node.seated === true) hoistedKinds.add(node.kind);
		if (node.unit === true) unitKinds.add(node.kind);
		if (node.leaf === true) leafKinds.add(node.kind);
		if ('admitsOnlyWhitespace' in node && node.admitsOnlyWhitespace === true) admitsOnlyWhitespace.add(node.kind);
		if ('elementSeats' in node) for (const seat of node.elementSeats ?? []) seatAt(node.kind, '*', seat);
		const slots = 'slots' in node ? node.slots : undefined;
		slotAccessors[node.kind] = Object.fromEntries((slots ?? []).map((slot) => [storageKeyOf(slot.name), slot.propertyName]));
		const derived = (slots ?? []).filter((slot) => isDerivedRole(slot.delimiterRole)).map((slot) => storageKeyOf(slot.name));
		if (derived.length > 0) derivedSlots[node.kind] = new Set(derived);
		if (slots !== undefined) {
			for (const slot of slots) {
				for (const value of slot.values) {
					if (value.kind !== 'node-ref') continue;
					if (value.seat !== undefined) seatAt(node.kind, slot.name, value.seat);
				}
			}
			slotKinds[node.kind] = Object.fromEntries(slots.map((slot) => [slot.propertyName, slotKindsOf(slot)]));
			slotNames[node.kind] = slots.map((slot) => slot.name);
			if (node.factoryShape !== undefined) {
				factorySlots[node.kind] = Object.fromEntries(slots.map((slot) => [slot.name, factorySlotMetaOf(slot)]));
				if ('delimiterPreference' in node && node.delimiterPreference !== undefined) {
					const { open, facet } = node.delimiterPreference;
					factorySlots[node.kind]![facet.propertyName] = { propertyName: facet.propertyName, required: false, multiple: false, nonEmpty: false, registered: true, optionDefault: facet.optionDefaultArm, preferenceOf: { open, facet: facet.name } };
				}
				if (node.modelType === 'list' && node.separatorCandidateKindNames !== undefined) {
					const repeated = slots.find((slot) => slot.multiple);
					if (repeated !== undefined) factorySlots[node.kind]![repeated.name] = { ...factorySlots[node.kind]![repeated.name]!, separator: node.resolvedSeparatorArm === undefined ? {} : { default: Number(node.resolvedSeparatorArm) } };
				}
			}
			slotRequired[node.kind] = Object.fromEntries(slots.map((slot) => [slot.propertyName, slot.required]));
			slotMultiple[node.kind] = Object.fromEntries(slots.map((slot) => [slot.propertyName, slot.multiple]));
			slotsRefusingBare[node.kind] = Object.fromEntries(slots.flatMap((slot) => (slot.refusesBare === undefined ? [] : [[slot.propertyName, slot.refusesBare]])));
			slotStorage[node.kind] = Object.fromEntries(slots.flatMap((slot) => (slot.storageInfo === undefined ? [] : [[slot.propertyName, slot.storageInfo]])));
		}
		if (node.factoryShape !== undefined) factoryShapes[node.kind] = node.factoryShape;
		if (node.rawFactoryName !== undefined) rawFactoryNames[node.kind] = node.rawFactoryName;
		if (node.coercer !== undefined) coercers[node.kind] = node.coercer;
		if (node.tokenInterior !== undefined) tokenInteriors[node.kind] = node.tokenInterior;
		if (node.factoryFields !== undefined) factoryFields[node.kind] = node.factoryFields;
		if ('subtypes' in node) subtypes[node.kind] = node.subtypes;
		if (node.bareAccepts !== undefined) bareAccepts[node.kind] = node.bareAccepts;
		if (node.textLeavesThrough !== undefined) textLeavesThrough[node.kind] = node.textLeavesThrough;
		if (node.forwardsTo !== undefined) forwardsTo[node.kind] = node.forwardsTo;
		if (node.forwardsArguments === true) forwardsArguments.add(node.kind);
		if ('defaultDelimiter' in node) listDefaults[node.kind] = node.defaultDelimiter;
		if ('elementKinds' in node) listElementKinds[node.kind] = node.elementKinds;
		if ('separatorCandidateKindNames' in node && node.separatorCandidateKindNames !== undefined) listSeparators[node.kind] = node.separatorCandidateKindNames;
		if ('fullForm' in node && node.fullForm !== undefined) fullForms[node.kind] = node.fullForm;
		if ('slotDefaults' in node && node.slotDefaults !== undefined) slotDefaults[node.kind] = node.slotDefaults;
		if ('flagTokens' in node && node.flagTokens !== undefined) flagTokens[node.kind] = { anon: new Set(node.flagTokens.anon), named: new Set(node.flagTokens.named) };
		if ('delimiterOf' in node && node.delimiterOf !== undefined) {
			delimiterTokens.add(node.kind);
			delimiterFacets[node.kind] = Object.fromEntries((slots ?? []).flatMap((slot) => (slot.delimiterRole === undefined ? [] : [[slot.name, { role: slot.delimiterRole, accessor: slot.propertyName }] as const])));
		}
	}
	return {
		root: model.root ?? undefined,
		displayUnions: model.displayUnions,
		irKeys,
		modelTypes,
		typeNames,
		renamedFrom,
		splitFrom,
		variantOf,
		leafPatterns,
		hoistedKinds,
		unitKinds,
		leafKinds,
		admitsOnlyWhitespace,
		seats,
		slotKinds,
		slotNames,
		slotStorage,
		slotAccessors,
		derivedSlots,
		factoryShapes,
		rawFactoryNames,
		coercers,
		tokenInteriors,
		reparseHosts: model.reparseHosts ?? NO_REPARSE_HOSTS,
		factoryFields,
		factorySlots,
		fieldAliasMap: model.fieldAliasMap,
		polymorphVariants: model.polymorphVariants,
		builderPaths,
		builderPathAlternates,
		subtypes,
		slotRequired,
		slotMultiple,
		slotDefaults,
		slotsRefusingBare,
		bareAccepts,
		textLeavesThrough,
		forwardsTo,
		forwardsArguments,
		listDefaults,
		listElementKinds,
		listSeparators,
		fullForms,
		delimiterTokens,
		delimiterFacets,
		flagTokens,
		relaxes: relaxesOf(model.relaxedKeywords),
		folds,
		foldedKindIds,
		besideSourceKindIds
	};
}

export function wrappedNodesOf(root: unknown, accessorOf: SlotAccessorOf): TypedNode[] {
	const nodes: TypedNode[] = [];
	walkWrappedTree(root, accessorOf, (node) => nodes.push(node));
	return nodes;
}

export function walkWrappedTree(
	root: unknown,
	accessorOf: SlotAccessorOf,
	visit: (w: TypedNode) => void,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void
): void {
	const seen = new Set<number>();
	const recurse = (w: unknown): void => {
		if (!hasNumericType(w)) return;
		if (isCoordinate(w)) {
			if (seen.has(w.$treeHandle)) return;
			seen.add(w.$treeHandle);
		}
		visit(w);
		for (const [, v] of slotValuesOf(w, accessorOf, onAccessorThrow)) {
			if (hasNumericType(v)) recurse(v);
			else if (Array.isArray(v)) for (const x of v) if (hasNumericType(x)) recurse(x);
		}
	};
	recurse(root);
}

export function materialize(root: unknown, accessorOf: SlotAccessorOf, onAccessorThrow?: (rec: AccessorThrowRecord) => void): AnyUntypedNode {
	return materializeValue(root, accessorOf, onAccessorThrow) as AnyUntypedNode;
}

export function materializeHoldingTree(
	root: unknown,
	accessorOf: SlotAccessorOf,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void
): AnyUntypedNode {
	const token = root !== null && typeof root === 'object' ? treeTokenOf(root) : undefined;
	return materializeValue(root, accessorOf, onAccessorThrow, undefined, token) as AnyUntypedNode;
}

export function materializeBuildInput(
	root: unknown,
	accessorOf: SlotAccessorOf,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void
): AnyUntypedNode {
	return validationNodeStorage === 'arena' ? materializeHoldingTree(root, accessorOf, onAccessorThrow) : materialize(root, accessorOf, onAccessorThrow);
}

export function materializeDetached(
	root: unknown,
	accessorOf: SlotAccessorOf,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void
): AnyUntypedNode {
	const token = root !== null && typeof root === 'object' ? treeTokenOf(root) : undefined;
	return readStored(() => materializeValue(root, accessorOf, onAccessorThrow, undefined, token, true)) as AnyUntypedNode;
}

export function materializeShallow(
	root: unknown,
	accessorOf: SlotAccessorOf,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void
): AnyUntypedNode {
	const ownRow = typeof root === 'object' && root !== null ? coordinateOf(root)?.$treeHandle : undefined;
	const token = typeof root === 'object' && root !== null ? treeTokenOf(root) : undefined;
	const asCoordinate = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(asCoordinate);
		if (!hasNumericType(value)) return value;
		const at = coordinateOf(value);
		return at?.$treeHandle !== undefined && at.$treeHandle !== ownRow ? holdingTreeOf(value, at) : materializeValue(value, accessorOf, onAccessorThrow, undefined, token);
	};
	return materializeValue(root, accessorOf, onAccessorThrow, asCoordinate, token) as AnyUntypedNode;
}

/**
 * Make `copy` hold the tree `original` holds, and return it. A copy made by
 * string keys, by JSON or by `detachCoordinates` holds no tree, and its
 * coordinates are refused at render; a tool that copies read data and still
 * renders it passes the tree on here.
 */
export function holdingTreeOf<T>(original: unknown, copy: T): T {
	const token = original !== null && typeof original === 'object' ? treeTokenOf(original) : undefined;
	if (token !== undefined) holdTree(copy, token);
	return copy;
}

/**
 * Detach `node` in place and keep it holding its tree, so the text-only
 * coordinates the detach leaves still render.
 */
export function detachedHoldingTree<T>(node: T): T {
	const token = node !== null && typeof node === 'object' ? treeTokenOf(node) : undefined;
	const detached = detachCoordinates(node);
	if (token !== undefined) holdTree(detached, token);
	return detached;
}

export interface AccessorThrowRecord {
	readonly key: string;
	readonly accessor: string;
	readonly type: unknown;
	readonly message: string;
}

export interface ValidatorSkip {
	readonly entry: string;
	readonly reason: string;
	readonly kind?: string;
	readonly input?: string;
}

function materializeValue(
	value: unknown,
	accessorOf: SlotAccessorOf,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void,
	slotValue: (value: unknown) => unknown = (inner) => materializeValue(inner, accessorOf, onAccessorThrow, undefined, token, detached),
	token?: TreeToken,
	detached = false
): unknown {
	if (Array.isArray(value)) {
		return value.map((entry) => materializeValue(entry, accessorOf, onAccessorThrow, slotValue, token, detached));
	}
	if (!hasNumericType(value)) return value;
	const { accessors, nullary } = accessorOf(value.$type);
	const materialized: Record<string, unknown> = {};
	for (const key of Object.keys(value)) {
		if (!isDataKey(key)) continue;
		if (key === '$text') {
			materialized.$text = nodeText(value);
			continue;
		}
		const raw = (value as Record<string, unknown>)[key];
		if (typeof raw === 'function') continue;
		if (key === '$_layout' && raw != null) {
			const layout = raw as NodeLayout;
			materialized.$_layout =
				layout.trivia === undefined
					? layout
					: {
							...layout,
							trivia: mapTriviaEntries(layout.trivia as TriviaSides<unknown>, (entries) =>
								entries.map((entry) => materializeValue(hydrateTriviaEntry(entry), accessorOf, onAccessorThrow, undefined, token))
							)
						};
			continue;
		}
		if (key.startsWith('_') && accessors[key] !== undefined) continue;
		materialized[key] = materializeValue(raw, accessorOf, onAccessorThrow, undefined, token, detached && isStorageKey(key));
	}
	const read = slotValuesOf(value, accessorOf, onAccessorThrow);
	const empty = materialized.$text === undefined && read.every(([, resolved]) => resolved === undefined);
	for (const [storageKey, resolved] of read) {
		if (resolved !== undefined || empty) materialized[storageKey] = slotValue(resolved);
	}
	if (coordinateOf(value) !== undefined) {
		const read = layoutOf(value);
		if (token !== undefined && read?.trivia !== undefined) holdTree(Object.values(read.trivia as object), token);
		const layout = { ...read, ...(materialized.$_layout as NodeLayout | undefined) };
		if (Object.keys(layout).length > 0) materialized.$_layout = layout;
	}
	if (detached && (nullary || holdsSlots(materialized))) detachCoordinate(materialized);
	if (token !== undefined) {
		holdTreeOn(materialized, token);
		carryRoute(value, materialized);
	}
	return materialized;
}

export function slotValuesOf(
	node: TypedNode,
	accessorOf: SlotAccessorOf,
	onAccessorThrow?: (rec: AccessorThrowRecord) => void
): [storageKey: string, value: unknown][] {
	const storesNone = (key: string): boolean => Object.hasOwn(node, key) && (node as unknown as Record<string, unknown>)[key] === undefined;
	return readSlotValues(node, accessorOf(node.$type).slots, accessorThrown(node, onAccessorThrow)).map(([key, value]) => [key, Array.isArray(value) && value.length === 0 && storesNone(key) ? undefined : value]);
}

export function storedSlotValues(node: object, accessorOf: SlotAccessorOf): [storageKey: string, value: unknown][] {
	return readStoredSlotValues(node, (kind) => accessorOf(kind).slots, hasNumericType(node) ? accessorThrown(node) : undefined);
}

function accessorThrown(node: TypedNode, onAccessorThrow?: (rec: AccessorThrowRecord) => void): (slot: RefusedSlot) => void {
	return ({ storageKey, accessor, error }) => {
		process.stderr.write(`[accessor-throw] key=${storageKey} accessor=${accessor} type=${node.$type} err=${error.message}\n`);
		onAccessorThrow?.({ key: storageKey, accessor, type: node.$type, message: error.message });
	};
}

export interface KindSlots {
	readonly kind: string;
	readonly slots: readonly QuerySlotEntry[];
	readonly accessors: Readonly<Record<string, string>>;
	readonly separator: boolean;
	readonly nullary: boolean;
}

/** A kind's slots, by the node's stamped kind id. */
export type SlotAccessorOf = (typeId: number) => KindSlots;

export function slotAccessorOf(
	table: QuerySlots,
	model: Pick<LoadedNodeModel, 'factoryShapes' | 'listSeparators'>,
	kindNameFromId: (id: number) => string | undefined
): SlotAccessorOf {
	const known = new Map<number, KindSlots>();
	return (typeId) => {
		const held = known.get(typeId);
		if (held !== undefined) return held;
		const kind = kindNameFromId(typeId);
		if (kind === undefined) throw new Error(`slotAccessorOf: kind id ${typeId} is not in the node model`);
		const slots = table[typeId] ?? [];
		const accessors = Object.fromEntries(slots.map(([accessor, , , storageKey]) => [storageKey, accessor]));
		const read: KindSlots = { kind, slots, accessors, separator: model.listSeparators[kind] !== undefined, nullary: model.factoryShapes[kind] === 'nullary' };
		known.set(typeId, read);
		return read;
	};
}

/** A kind's slot name as a config builds it and its accessor reads it, from the model's slot name. */
export function slotNameOf(model: Pick<LoadedNodeModel, 'slotAccessors'>): (kind: string, slot: string) => string {
	return (kind, slot) => {
		const name = model.slotAccessors[kind]?.[storageKeyOf(slot)];
		if (name === undefined) throw new Error(`slotNameOf: ${kind} has no slot ${slot} in the node model`);
		return name;
	};
}

export async function loadSlotAccessorOf(grammar: string): Promise<SlotAccessorOf> {
	const { querySlots } = await requireGrammarModule(grammar, 'utils.ts');
	return slotAccessorOf(querySlots as QuerySlots, await loadNodeModel(grammar), await loadStorageKindNameFromId(grammar));
}

export interface TypedNode {
	readonly $type: number;
	readonly [k: string]: unknown;
}
function hasNumericType(v: unknown): v is TypedNode {
	return !!v && typeof v === 'object' && typeof (v as { $type?: unknown }).$type === 'number';
}

export type IrEntry = Readonly<Record<string, unknown>>;

export interface IrSurface {
	readonly entries: Record<string, IrEntry>;
	readonly seats: SeatTable;
	readonly modelTypes: Record<string, string>;
	readonly unitKinds: ReadonlySet<string>;
}

export async function loadScopedBuilders(grammar: string): Promise<Readonly<Record<string, FactoryEntry>>> {
	const builders = await loadBuilders(grammar);
	return scopeBuilders(await loadNativeEngine(grammar), builders);
}

export async function loadIrSurface(grammar: string): Promise<IrSurface | undefined> {
	const mod = await importGrammarModule(grammar, 'ir-strict.ts');
	if (mod?.ir === undefined) return undefined;
	const model = await loadNodeModel(grammar);
	const entries: Record<string, IrEntry> = {};
	const engine = await loadNativeEngine(grammar);
	for (const [kind, irKey] of Object.entries(model.irKeys)) {
		const entry = mod.ir[irKey];
		if (entry !== null && (typeof entry === 'object' || typeof entry === 'function')) entries[kind] = scopeBuilders(engine, entry as IrEntry);
	}
	return { entries, seats: model.seats, modelTypes: model.modelTypes, unitKinds: model.unitKinds };
}

export const FAILED_RUN = { total: 0, pass: 0, fail: 1, skip: 0 } as const;

export async function loadStorageKindNameFromId(grammar: string): Promise<(id: number) => string | undefined> {
	const kindNames = (await requireGrammarModule(grammar, 'types.ts')).KIND_NAMES;
	return (id: number) => kindNames.get(id);
}

export async function loadIsLeafKind(grammar: string): Promise<(kindId: number) => boolean> {
	const kindNameFromId = await loadKindNameFromId(grammar);
	const model = await loadNodeModel(grammar);
	return (kindId) => isLeafKind(model, kindNameFromId(kindId));
}

export function isLeafKind(model: Pick<LoadedNodeModel, 'leafKinds'>, kind: string): boolean {
	return model.leafKinds.has(kind);
}

export async function loadKindNameFromId(grammar: string): Promise<(id: number) => string> {
	const kindNames = (await requireGrammarModule(grammar, 'types.ts')).KIND_DISPLAY_NAMES;
	return (id: number) => {
		const name = kindNames.get(id);
		if (name === undefined) throw new Error(`${grammar}: kind id ${id} has no name in KIND_DISPLAY_NAMES`);
		return name;
	};
}

export async function loadKindIdFromName(grammar: string): Promise<(name: string) => number> {
	return (await requireGrammarModule(grammar, 'types.ts')).kindIdFromName;
}

export async function loadLanguageForGrammar(grammar: string): Promise<ParserLanguage & { readonly isOverride: boolean }> {
	const { assertGeneratedManifestsClean } = await load('generatedManifest');
	if (isGrammar(grammar)) assertGeneratedManifestsClean([grammar]);
	const overrideWasm = join(semmetreeDirOf({ dir: grammarPackageDir(grammar) }), 'parser.wasm');
	if (existsSync(overrideWasm)) return { ...(await languageAt(overrideWasm)), isOverride: true };
	return { ...(await upstreamLanguageOf(grammar)), isOverride: false };
}

export type { FactoryEntry, Hydrate } from '../grammar-internals.ts';

export interface NodeToConfigOpts {
	readonly accessorOf: SlotAccessorOf;
	readonly shownKind?: string;
	readonly interiorOf?: (kind: string) => TokenInterior | undefined;
	readonly tree?: TreeHandle;
	readonly hydrate?: Hydrate;
	readonly factoryMap?: Record<string, FactoryEntry>;
	readonly factoryShapes?: Record<string, FactoryShape>;
	readonly fieldAliasMap?: Record<string, Record<string, string>>;
	readonly factoryFields?: Record<string, readonly string[]>;
	readonly factorySlots?: Record<string, Record<string, FactorySlotMeta>>;
	readonly omitOptionDefaults?: boolean;
	readonly cstNodeKindHint?: string;
	readonly firstNamedChildKindHint?: string;
	readonly namedChildKindHints?: readonly string[];
	readonly _parentKind?: string;
	readonly _fieldName?: string;
	readonly _depth?: number;
	readonly _path?: string;
	readonly _built?: unknown[];
	readonly kindNameFromId?: (id: number) => string | undefined;
	readonly surface?: IrSurface;
}

export interface ReadNodeLike {
	readonly $type?: number;
	readonly $text?: string | (() => string);
	readonly $_layout?: NodeLayout;
}

function pathOf(opts: NodeToConfigOpts): string {
	return opts._path ?? 'the root';
}

function resolveAliasedKind(
	rawKind: string,
	parentKind: string | undefined,
	fieldName: string | undefined,
	fieldAliasMap: NodeToConfigOpts['fieldAliasMap']
): string {
	if (fieldAliasMap && parentKind && fieldName) {
		const key = `${parentKind}.${fieldName}`;
		const targetMap = fieldAliasMap[key];
		if (targetMap && targetMap[rawKind]) return targetMap[rawKind]!;
	}
	return rawKind;
}

function resolveChild(child: unknown, opts: NodeToConfigOpts): unknown {
	if (child == null) return child;
	if (typeof child === 'string' || typeof child === 'number') return child;
	if (typeof child !== 'object') return child;
	const c = child as ReadNodeLike;
	const { tree, factoryMap, fieldAliasMap, _depth = 0, _parentKind, _fieldName } = opts;
	if (!tree || !factoryMap) return child;
	const hydrated = hydrateForConfig(c, opts);
	if (builtNodes.has(hydrated)) return hydrated;
	const rawTypeId = hydrated.$type ?? c.$type;
	const rawKind = rawTypeId !== undefined ? (opts.kindNameFromId?.(rawTypeId) ?? String(rawTypeId)) : undefined;
	if (!rawKind) return hydrated;
	if (_depth > 64) throw new Error(`nodeToConfig: ${rawKind} is nested more than 64 deep, at ${pathOf(opts)}`);
	let kind = resolveAliasedKind(rawKind, _parentKind, _fieldName, fieldAliasMap);
	let factory = factoryMap![kind];
	if (!factory && kind.startsWith('_')) {
		const strippedKind = kind.slice(1);
		const strippedFactory = factoryMap![strippedKind];
		if (strippedFactory) {
			kind = strippedKind;
			factory = strippedFactory;
		}
	}
	if (!factory) {
		const inner = soleWrappedNode(hydrated, opts);
		if (inner === undefined) throw new Error(`nodeToConfig: ${kind} has no factory and no single wrapped child, at ${pathOf(opts)}`);
		return resolveChild(inner, { ...opts, _depth: _depth + 1 });
	}
	return buildWithFactory(hydrated, kind, factory, { ...opts, _depth: _depth + 1 });
}

function wrappedValues(node: ReadNodeLike, opts: NodeToConfigOpts): unknown[] {
	return storedSlotValues(node, opts.accessorOf).flatMap(([, value]) => (value === undefined ? [] : [value]));
}

function soleWrappedNode(hydrated: ReadNodeLike, opts: NodeToConfigOpts): ReadNodeLike | undefined {
	const values = wrappedValues(hydrated, opts);
	if (values.length !== 1) return undefined;
	const value = values[0];
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
	const kind = rawChildKindName(value, opts.kindNameFromId);
	if (kind === undefined) return undefined;
	const has = opts.factoryMap?.[kind] ?? (kind.startsWith('_') ? opts.factoryMap?.[kind.slice(1)] : undefined);
	return has === undefined ? undefined : (value as ReadNodeLike);
}

function readNodeText(node: ReadNodeLike, opts: NodeToConfigOpts): string {
	const text = sourceTextOf(node as object, opts.tree);
	if (text !== undefined) return text;
	const values = wrappedValues(node, opts);
	const wrapped = values.length === 1 ? values[0] : undefined;
	return wrapped !== null && typeof wrapped === 'object' && !Array.isArray(wrapped) ? readNodeText(wrapped as ReadNodeLike, opts) : '';
}

function hydrateForConfig(c: ReadNodeLike, opts: NodeToConfigOpts): ReadNodeLike {
	const { tree, hydrate } = opts;
	return tree !== undefined && hydrate !== undefined && isCoordinate(c) ? (hydrate(c, tree) as ReadNodeLike) : c;
}

const ARM_ROUTE = Symbol('armRoute');
const FLATTENED = Symbol('flattened');
const POSITIONAL = Symbol('positional');
const SEAT_KIND = Symbol('seatKind');

interface ArmRoute {
	readonly mount: string;
	readonly args: readonly unknown[] | undefined;
	readonly seated?: true;
}

function armRouteOf(config: Record<string, unknown>): ArmRoute | undefined {
	return (config as Record<symbol, unknown>)[ARM_ROUTE] as ArmRoute | undefined;
}

function positionalOf(config: Record<string, unknown>): readonly unknown[] | undefined {
	return (config as Record<symbol, unknown>)[POSITIONAL] as readonly unknown[] | undefined;
}

function flattenedOf(config: Record<string, unknown>): true | readonly unknown[] | undefined {
	return (config as Record<symbol, true | readonly unknown[] | undefined>)[FLATTENED];
}

function readValueKind(value: unknown, opts: NodeToConfigOpts): string | undefined {
	if (typeof value === 'number') return opts.kindNameFromId?.(value);
	return rawChildKindName(value, opts.kindNameFromId);
}

function seatForSlotValue(
	parentKind: string | undefined,
	slotName: string,
	value: unknown,
	opts: NodeToConfigOpts
): Seat | undefined {
	const surface = opts.surface;
	if (surface === undefined || parentKind === undefined) return undefined;
	const table = surface.seats[parentKind]?.[slotName] ?? surface.seats[parentKind]?.['*'];
	if (table === undefined) return undefined;
	if (Array.isArray(value)) return Object.values(table).find((seat) => seat.shape === 'elements');
	if (typeof value === 'string') {
		const textArms = Object.values(table).filter(
			(seat) => seat.shape === 'arm' && surface.modelTypes[seat.kind] === 'pattern'
		);
		return textArms.length === 1 ? textArms[0] : undefined;
	}
	const kind = readValueKind(value, opts);
	return kind === undefined ? undefined : table[kind];
}

export function withSeatKind<C extends Record<string, unknown>>(config: C, seatKind: string): C {
	Object.defineProperty(config, SEAT_KIND, { value: seatKind, enumerable: false });
	return config;
}

export function seatKindOf(config: unknown): string | undefined {
	return typeof config === 'object' && config !== null ? (config as { [SEAT_KIND]?: string })[SEAT_KIND] : undefined;
}

function projects(seat: Seat, item: unknown, opts: NodeToConfigOpts): boolean {
	return seat.shape !== 'forwarded' && (seat.shape !== 'elements' || readValueKind(item, opts) === seat.kind);
}

export function seatProjects(parentKind: string, slotName: string, value: unknown, item: unknown, opts: NodeToConfigOpts): boolean {
	const seat = seatForSlotValue(parentKind, slotName, value, opts);
	return seat !== undefined && projects(seat, item, opts);
}

function childOpts(opts: NodeToConfigOpts): NodeToConfigOpts {
	return { ...opts, _depth: (opts._depth ?? 0) + 1 };
}

function projectElements(
	items: readonly unknown[],
	seat: Seat,
	parentKind: string | undefined,
	slotName: string | undefined,
	opts: NodeToConfigOpts
): unknown[] {
	return items.map((item) => {
		if (!projects(seat, item, opts)) {
			return resolveChild(item, memberValueOpts(opts, parentKind, slotName));
		}
		const element = hydrateForConfig(item as ReadNodeLike, opts);
		const config = nodeToConfig(element, childOpts(opts));
		carryGroupTrivia(element, 'elements', config, opts);
		return withSeatKind(config, seat.kind);
	});
}

/** Groups whose trivia had no built child to move to, by seat shape: the cases a seat cannot spell. */
export const seatedTriviaEdges: { readonly seat: string; readonly group: string; readonly children: string }[] = [];

/**
 * A seated group has no ir object, so its own trivia moves onto the children
 * the call builds: leading entries to the first built child, trailing entries to
 * the last. A moved trailing entry keeps its place relative to what follows the
 * group: its tokens-between grows by the group's own tokens after that child
 * (a trailing delimiter). One rule for every seat shape; a group with trivia
 * and no built child at that edge is recorded in `seatedTriviaEdges`.
 */
function carryGroupTrivia(group: ReadNodeLike, seat: string, container: Record<string, unknown>, opts: NodeToConfigOpts): void {
	const resolved = groupSides(group, opts);
	if (resolved === undefined) return;
	const holders: { holder: Record<string, unknown>; key: string }[] = [];
	for (const [key, value] of Object.entries(container)) {
		if (Array.isArray(value)) value.forEach((_, index) => holders.push({ holder: value as unknown as Record<string, unknown>, key: String(index) }));
		else holders.push({ holder: container, key });
	}
	const move = (at: { holder: Record<string, unknown>; key: string } | undefined, side: 'leading' | 'trailing', entries: readonly unknown[] | undefined): void => {
		if (entries === undefined || entries.length === 0) return;
		const child = at?.holder[at.key];
		if (at === undefined || isLeafLiteral(child) || typeof (child as Partial<BuiltSided> | null | undefined)?.$update !== 'function') {
			seatedTriviaEdges.push({ seat, group: String(group.$type), children: at === undefined ? 'none' : isLeafLiteral(child) ? 'leaf' : typeof child });
			return;
		}
		(child as BuiltSided).$update((draft) => void (draft.$trivia[side] = side === 'leading' ? [...entries, ...draft.$trivia.leading] : [...draft.$trivia.trailing, ...entries]));
	};
	const nodes = (entries: readonly unknown[] | undefined) => entries?.filter((entry) => typeof entry !== 'number');
	move(holders[0], 'leading', nodes(resolved.leading));
	move(holders[holders.length - 1], 'trailing', nodes(resolved.trailing));
}

function projectArmSlot(
	seat: Seat,
	parentKind: string,
	slot: SlotModel,
	value: unknown,
	opts: NodeToConfigOpts,
	out: Record<string, unknown>
): void {
	if (seat.mount === undefined) throw new Error(`ir surface: arm seat ${seat.kind} on ${parentKind} has no mount`);
	const key = slot.key;
	const setRoute = (mount: string, args: readonly unknown[] | undefined, seated?: true): void => {
		const existing = armRouteOf(out);
		const composed = existing === undefined ? mount : `${existing.mount}.${mount}`;
		Object.defineProperty(out, ARM_ROUTE, {
			value: { mount: composed, args, ...(seated === undefined ? {} : { seated }) } satisfies ArmRoute,
			enumerable: false,
			configurable: true
		});
	};
	const modelType = opts.surface?.modelTypes[seat.kind];
	if (typeof value === 'number' || opts.surface?.unitKinds.has(seat.kind) === true)
		return setRoute(seat.mount, undefined);
	const childShape = opts.factoryShapes?.[seat.kind] ?? 'config';
	if (typeof value === 'string' || modelType === 'pattern' || childShape === 'text') {
		const args = [
			typeof value === 'string' ? value : readNodeText(hydrateForConfig(value as ReadNodeLike, opts), opts)
		];
		out[key] = args;
		return setRoute(seat.mount, args);
	}
	const child = hydrateForConfig(value as ReadNodeLike, opts);
	const inner = childOpts(opts);
	const config = nodeToConfig(child, inner);
	const nested = armRouteOf(config);
	const mount = nested === undefined ? seat.mount : `${seat.mount}.${nested.mount}`;
	const parentShape = opts.factoryShapes?.[parentKind] ?? 'config';
	if (parentShape === 'config' && childShape === 'config') {
		if (seat.seated === true) out[key] = config;
		else if (nested?.seated === true) out[key] = factoryArgs(seat.kind, childShape, config, child, inner);
		else Object.assign(out, config);
		return setRoute(mount, undefined, nested?.seated);
	}
	const args = factoryArgs(seat.kind, childShape, config, child, inner);
	if (seat.seated === true && nested === undefined) {
		if (args.length !== 1) {
			throw new Error(
				`ir surface: seated arm ${seat.kind} on ${parentKind} takes ${args.length} arguments; a seated arm takes one`
			);
		}
		out[key] = args[0];
	} else {
		out[key] = args;
	}
	setRoute(mount, args, seat.seated);
}

function projectSeatedSlot(
	seat: Seat,
	parentKind: string,
	slot: SlotModel,
	value: unknown,
	opts: NodeToConfigOpts,
	out: Record<string, unknown>
): void {
	const key = slot.key;
	switch (seat.shape) {
		case 'flatten': {
			const groupNode = hydrateForConfig(value as ReadNodeLike, opts);
			const inner = childOpts(opts);
			const group = nodeToConfig(groupNode, inner);
			if (seat.always === true) {
				Object.assign(out, group);
				return;
			}
			if (Object.keys(group).length === 0) {
				out[key] = resolveChild(groupNode, memberValueOpts(opts, parentKind, slot.name));
				return;
			}
			const nested = armRouteOf(group);
			if (nested !== undefined) {
				throw new Error(
					`ir surface: ${seat.kind}.${nested.mount} is an arm route inside a group flattened on ${parentKind}; the flatten has no spelling for it`
				);
			}
			carryGroupTrivia(groupNode, 'flatten', group, inner);
			Object.assign(out, group);
			const groupShape = opts.factoryShapes?.[seat.kind] ?? 'config';
			const flattened = groupShape === 'config' ? true : factoryArgs(seat.kind, groupShape, group, groupNode, inner);
			Object.defineProperty(out, FLATTENED, { value: flattened, enumerable: false });
			return;
		}
		case 'elements':
			out[key] = projectElements(Array.isArray(value) ? value : value === undefined ? [] : [value], seat, parentKind, slot.name, opts);
			return;
		case 'tuple': {
			const child = hydrateForConfig(value as ReadNodeLike, opts);
			const inner = childOpts(opts);
			const childShape = opts.factoryShapes?.[seat.kind] ?? 'config';
			const args = factoryArgs(seat.kind, childShape, nodeToConfig(child, inner), child, inner);
			carryGroupTrivia(child, 'tuple', args as unknown as Record<string, unknown>, opts);
			out[key] = args;
			if ((opts.factoryShapes?.[parentKind] ?? 'config') !== 'config') {
				Object.defineProperty(out, POSITIONAL, { value: args, enumerable: false });
			}
			return;
		}
		case 'arm':
			projectArmSlot(seat, parentKind, slot, value, opts, out);
			return;
		case 'forwarded':
			assignSlotToConfig(slot, value, memberValueOpts(opts, parentKind, slot.name), out);
			return;
	}
}

function splitRegisteredSlots(
	kind: string,
	config: Record<string, unknown>,
	opts: Pick<NodeToConfigOpts, 'factorySlots' | 'omitOptionDefaults'>
): { readonly base: Record<string, unknown>; readonly registered: Record<string, unknown> | undefined } {
	const slotMeta = opts.factorySlots?.[kind];
	if (slotMeta === undefined) return { base: config, registered: undefined };
	const metaOf = (key: string): FactorySlotMeta | undefined => Object.values(slotMeta).find((meta) => meta.propertyName === key);
	const registeredKeys = Object.keys(config).filter((key) => metaOf(key)?.registered === true);
	if (registeredKeys.length === 0) return { base: config, registered: undefined };
	const base: Record<string, unknown> = { ...config };
	const registered: Record<string, unknown> = {};
	for (const key of registeredKeys) {
		if (opts.omitOptionDefaults !== true || base[key] !== metaOf(key)!.optionDefault) registered[key] = base[key];
		delete base[key];
	}
	return { base, registered: Object.keys(registered).length > 0 ? registered : undefined };
}

export function factoryArgs(
	kind: string,
	shape: FactoryShape,
	config: Record<string, unknown>,
	referenceData: ReadNodeLike,
	opts: NodeToConfigOpts
): readonly unknown[] {
	const route = armRouteOf(config);
	if (shape === 'config') {
		const { base, registered } = splitRegisteredSlots(kind, config, opts);
		const listOptions = separatedListFactoryOptions(referenceData, opts.accessorOf, opts.factorySlots?.[kind], opts.omitOptionDefaults === true);
		const options = {
			...(listOptions?.separator !== undefined && !('separator' in base) ? { separator: listOptions.separator } : {}),
			...(listOptions?.delimiter !== undefined && !('delimiter' in base) ? { delimiter: listOptions.delimiter } : {}),
			...registered
		};
		return Object.keys(options).length > 0 ? [base, options] : [base];
	}
	if (route !== undefined) return route.args ?? [];
	const positional = positionalOf(config);
	if (positional !== undefined) return positional;
	if (shape === 'direct' || shape === 'forwarded') {
		const { base, registered } = splitRegisteredSlots(kind, config, opts);
		const flattened = flattenedOf(config);
		const value =
			flattened === undefined ? directFactoryValue(kind, base, opts.factorySlots, opts.factoryFields) : flattened === true ? base : flattened[0];
		return registered === undefined ? [value] : [value, registered];
	}
	const { base, registered } = splitRegisteredSlots(kind, config, opts);
	const elements = getChildFactoryArgs(kind, base, opts.factorySlots, opts.factoryFields);
	const options = shape === 'elements' ? separatedListFactoryOptions(referenceData, opts.accessorOf, opts.factorySlots?.[kind], opts.omitOptionDefaults === true) : registered;
	return options !== undefined ? [options, ...elements] : elements;
}

function walkMount(entry: IrEntry, mount: string): IrEntry | undefined {
	let at: IrEntry | undefined = entry;
	for (const segment of mount.split('.')) {
		if (at === undefined) return undefined;
		at = at[segment] as IrEntry | undefined;
	}
	return at;
}

function irStrictFor(
	kind: string,
	config: Record<string, unknown> | undefined,
	opts: NodeToConfigOpts
): ((...args: unknown[]) => unknown) | undefined {
	const entry = opts.surface?.entries[kind];
	if (entry === undefined) return undefined;
	const route = config === undefined ? undefined : armRouteOf(config);
	const target = route === undefined ? entry : walkMount(entry, route.mount);
	if (typeof target === 'function') return target as (...args: unknown[]) => unknown;
	throw new Error(`ir surface: ${kind}${route === undefined ? '' : `.${route.mount}`} is not a function`);
}

function buildWithFactory(
	referenceData: ReadNodeLike,
	kind: string,
	entry: FactoryEntry,
	opts: NodeToConfigOpts
): unknown {
	const shape = opts.factoryShapes?.[kind] ?? 'config';
	if (shape === 'constant') return entry;
	const factory = entry as (...args: unknown[]) => unknown;
	const children: unknown[] = [];
	const tracked = { ...opts, _built: children };
	let built: unknown;
	try {
		if (shape === 'text') {
			built = (irStrictFor(kind, undefined, opts) ?? factory)(readNodeText(referenceData, opts));
			if (isLeafLiteral(built)) leafSources.set(built, referenceData);
			else writeSides(referenceData, built, tracked);
		} else {
			const config = nodeToConfig(referenceData, tracked);
			built = (irStrictFor(kind, config, opts) ?? factory)(...factoryArgs(kind, shape, config, referenceData, opts));
			writeSides(referenceData, built, tracked);
		}
	} catch (error) {
		for (const node of [built, ...children]) disposeBuilt(node);
		throw error;
	}
	if (built === null || built === undefined) for (const node of children) disposeBuilt(node);
	else {
		if (typeof built === 'object') builtNodes.add(built);
		opts._built?.push(built, ...children);
	}
	return built;
}

export function disposeBuilt(node: unknown): void {
	(node as Partial<Disposable> | null | undefined)?.[Symbol.dispose]?.();
}

function isTextKind(value: unknown, opts: NodeToConfigOpts): boolean {
	const type = typeof value === 'object' && value !== null ? (value as { readonly $type?: unknown }).$type : undefined;
	const name = typeof type === 'number' ? opts.kindNameFromId?.(type) : undefined;
	return name !== undefined && opts.factoryShapes?.[name] === 'text';
}

const leafSources = new WeakMap<object, ReadNodeLike>();

const builtNodes = new WeakSet<object>();

export type SidedDraft = { readonly $trivia: { leading: readonly unknown[]; trailing: readonly unknown[]; inner?: readonly unknown[] } };
export type BuiltSided = { $update(callback: (draft: SidedDraft) => void): void };
type LeafSides = { readonly path: readonly (string | number)[]; readonly sides: NodeTrivia };

function* placedLeafSides(source: ReadNodeLike, built: unknown, opts: NodeToConfigOpts, path: readonly (string | number)[] = []): Generator<LeafSides> {
	if (built === null || typeof built !== 'object') return;
	const kind = (built as { readonly $type?: unknown }).$type;
	if (typeof kind !== 'number' || kind !== source.$type) return;
	const parentKind = opts.kindNameFromId?.(kind);
	const reads = new Map(storedSlotValues(source as object, opts.accessorOf));
	for (const [storage, held] of storedSlotValues(built, opts.accessorOf)) {
		if (typeof held !== 'object' || held === null) continue;
		const value = reads.get(storage);
		const sources = [value].flat();
		const accessor = opts.accessorOf(kind).accessors[storage] ?? storage.slice(1);
		const items = [storedSlotRead(built, accessor, storage, Array.isArray(held))].flat();
		for (let index = 0; index < items.length && index < sources.length; index++) {
			const read = hydrateForConfig(sources[index] as ReadNodeLike, opts);
			if (typeof read !== 'object' || read === null) continue;
			const at = [...path, accessor, ...(Array.isArray(held) ? [index] : [])];
			if (!isTextKind(items[index], opts)) {
				if (parentKind !== undefined && seatProjects(parentKind, storage.slice(1), value, read, opts)) yield* placedLeafSides(read, items[index], opts, at);
				continue;
			}
			const from = isLeafLiteral(read) ? leafSources.get(read) : read;
			const sides = from === undefined ? undefined : groupSides(from, opts);
			if (sides !== undefined) yield { path: at, sides };
		}
	}
}

export function tableSides(source: ReadNodeLike, accessorOf: SlotAccessorOf, build: (read: unknown) => unknown): NodeTrivia | undefined {
	const entries = (side: TriviaSideName): readonly TriviaEntry[] =>
		sideOf(source as object, side).flatMap((entry): TriviaEntry[] => {
			if (isNode(entry) && entry.$type === ERROR_KIND_ID) return [entry];
			if (!isCoordinate(entry) && !(isNode(entry) && coordinateOf(entry) !== undefined)) return isNode(entry) || typeof entry === 'number' ? [entry] : [];
			const built = build(commentOf(entry, accessorOf));
			if (!isNode(built)) throw new Error(`ir lane: a comment built to ${JSON.stringify(built)}, not a node`);
			return [built];
		});
	const [leading, trailing, inner] = [entries('leading'), entries('trailing'), entries('inner')];
	if (leading.length === 0 && trailing.length === 0 && inner.length === 0) return undefined;
	return { leading, trailing, ...(inner.length > 0 && { inner }) };
}

function groupSides(source: ReadNodeLike, opts: NodeToConfigOpts): NodeTrivia | undefined {
	const tree = treeOf(source as object);
	if (tree !== undefined) return tableSides(source, opts.accessorOf, (read) => resolveChild(read, { ...childOpts(opts), tree }));
	const carried = writtenSides(source as object);
	const built = (entry: TriviaEntry): unknown => resolveChild(isCoordinate(entry) ? commentOf(entry, opts.accessorOf) : entry, childOpts(opts));
	return carried && (mapTriviaEntries(carried, (entries) => entries.map(built)) as NodeTrivia);
}

function commentOf(entry: unknown, accessorOf: SlotAccessorOf): AnyUntypedNode {
	return materializeHoldingTree(isCoordinate(entry) ? hydrateTriviaEntry(entry) : entry, accessorOf);
}

function writeSides(source: ReadNodeLike, built: unknown, opts: NodeToConfigOpts): void {
	if (built === null || typeof built !== 'object') return;
	const leaves = [...placedLeafSides(source, built, opts)];
	const own = groupSides(source, opts);
	if (own === undefined && leaves.length === 0) return;
	(built as BuiltSided).$update((draft) => {
		for (const { path, sides } of leaves) Object.assign((path.reduce<unknown>((part, step) => (part as Readonly<Record<string | number, unknown>>)[step], draft) as SidedDraft).$trivia, sides);
		if (own !== undefined) Object.assign(draft.$trivia, own);
	});
}

function directFactoryValue(
	kind: string,
	config: unknown,
	factorySlots: NodeToConfigOpts['factorySlots'],
	factoryFields: NodeToConfigOpts['factoryFields']
): unknown {
	const slotNames = Object.keys(factorySlots?.[kind] ?? {});
	const rawName = slotNames.length === 1 ? slotNames[0] : factoryFields?.[kind]?.[0];
	const record = config as Record<string, unknown>;
	if (rawName !== undefined) return record[slotKeyOf(factorySlots, kind, rawName)];
	return getChildFactoryArgs(kind, record, factorySlots, factoryFields)[0];
}

function isIdentifierShapedFieldKey(key: string): boolean {
	return /^[a-zA-Z_][\w]*$/.test(key);
}

function slotOrigin(slot: SlotModel): SlotOrigin {
	return slot.origin;
}

export function slotKeyOf(factorySlots: NodeToConfigOpts['factorySlots'], kind: string, name: string): string {
	const key = factorySlots?.[kind]?.[name]?.propertyName;
	if (key === undefined) throw new Error(`nodeToConfig: ${kind}.${name} has no slot in the node model`);
	return key;
}

function memberValueOpts(
	opts: NodeToConfigOpts,
	parentKind: string | undefined,
	fieldName: string | undefined
): NodeToConfigOpts {
	return {
		...opts,
		_parentKind: parentKind,
		_fieldName: fieldName,
		_path: `${opts._path === undefined ? '' : `${opts._path} > `}${parentKind ?? '?'}.${fieldName ?? '?'}`,
		firstNamedChildKindHint: undefined,
		namedChildKindHints: undefined
	};
}

function resolveMemberValue(value: readonly unknown[] | unknown, childOpts: NodeToConfigOpts): unknown {
	return Array.isArray(value) ? value.map((item) => resolveChild(item, childOpts)) : resolveChild(value, childOpts);
}

function lookupFactorySlotMeta(opts: NodeToConfigOpts, slot: SlotModel): FactorySlotMeta | undefined {
	const parentKind = opts._parentKind;
	return parentKind ? opts.factorySlots?.[parentKind]?.[slot.name] : undefined;
}

function slotModelArityFromMeta(slotMeta: FactorySlotMeta | undefined, unnamed: boolean): 'one' | 'many' {
	if (!slotMeta) return unnamed ? 'many' : 'one';
	return slotMeta.multiple ? 'many' : 'one';
}

function createNamedConfigSlotModel(
	parentKind: string | undefined,
	name: string,
	factorySlots: NodeToConfigOpts['factorySlots']
): SlotModel {
	if (parentKind === undefined) throw new Error(`nodeToConfig: slot ${name} has no parent kind`);
	return createNamedSlotModel(name, slotKeyOf(factorySlots, parentKind, name), slotModelArityFromMeta(factorySlots?.[parentKind]?.[name], false));
}

function hasDeclaredFactorySlot(parentKind: string | undefined, name: string, opts: NodeToConfigOpts): boolean {
	if (!parentKind) return false;
	if (opts.factorySlots?.[parentKind]?.[name] !== undefined) return true;
	return opts.factoryFields?.[parentKind]?.includes(name) ?? false;
}

function shouldNormalizeConfigSlotAsMany(slot: SlotModel, slotMeta: FactorySlotMeta | undefined): boolean {
	return slotModelArityFromMeta(slotMeta, slotOrigin(slot) === 'kind') === 'many';
}

function rawChildKindName(
	value: unknown,
	kindNameFromId: ((id: number) => string | undefined) | undefined
): string | undefined {
	if (value == null || typeof value !== 'object') return undefined;
	const rawType = (value as ReadNodeLike).$type;
	return typeof rawType === 'number' ? kindNameFromId?.(rawType) : undefined;
}

function narrowSingularUnnamedChildrenValue(
	slot: SlotModel,
	value: readonly unknown[] | unknown,
	childOpts: NodeToConfigOpts,
	slotMeta: FactorySlotMeta | undefined
): readonly unknown[] | unknown {
	if (
		slotOrigin(slot) !== 'kind' ||
		slot.name !== 'children' ||
		!slotMeta ||
		slotMeta.multiple
	) {
		return value;
	}
	if (!Array.isArray(value) || value.length <= 1) return value;
	const hintedKind =
		childOpts.namedChildKindHints?.length === 1 ? childOpts.namedChildKindHints[0] : childOpts.firstNamedChildKindHint;
	if (hintedKind) {
		const hinted = value.filter((item) => rawChildKindName(item, childOpts.kindNameFromId) === hintedKind);
		if (hinted.length === 1) return hinted[0]!;
	}
	const named = value.filter((item): item is ReadNodeLike => item != null && typeof item === 'object');
	if (named.length === 1) return named[0];
	return value;
}

function normalizeConfigSlotValue(
	slot: SlotModel,
	value: readonly unknown[] | unknown,
	childOpts: NodeToConfigOpts,
	slotMeta: FactorySlotMeta | undefined
): unknown {
	const narrowed = narrowSingularUnnamedChildrenValue(slot, value, childOpts, slotMeta);
	const read = resolveMemberValue(narrowed, childOpts);
	const resolved = spelledMember(read, slotMeta?.spellings);
	if (shouldNormalizeConfigSlotAsMany(slot, slotMeta)) {
		const items: readonly unknown[] = Array.isArray(resolved) ? resolved : resolved == null ? [] : [resolved];
		if (slotMeta?.nonEmpty && items.length === 0) {
			throw new TypeError(`nodeToConfig: repeated slot ${JSON.stringify(slot.name)} requires at least one value`);
		}
		return items;
	}
	if (Array.isArray(resolved)) {
		if (resolved.length === 0) {
			if (slotMeta?.required) {
				throw new TypeError(`nodeToConfig: singular slot ${JSON.stringify(slot.name)} requires one value`);
			}
			return undefined;
		}
		if (resolved.length !== 1) {
			throw new TypeError(
				`nodeToConfig: singular slot ${JSON.stringify(slot.name)} received ${resolved.length} values`
			);
		}
		return resolved[0];
	}
	if (resolved == null && slotMeta?.required) {
		throw new TypeError(`nodeToConfig: singular slot ${JSON.stringify(slot.name)} requires one value`);
	}
	return resolved;
}

export function getChildFactoryArgs(
	kind: string,
	childConfig: Record<string, unknown>,
	factorySlots: NodeToConfigOpts['factorySlots'],
	factoryFields?: Record<string, readonly string[]>
): readonly unknown[] {
	const declaredField = factoryFields?.[kind]?.[0];
	const childrenValue = childConfig[declaredField ? slotKeyOf(factorySlots, kind, declaredField) : 'children'];
	const childrenMeta = factorySlots?.[kind]?.[declaredField ?? 'children'];
	if (slotModelArityFromMeta(childrenMeta, true) === 'one') {
		return childrenValue == null ? [] : [childrenValue];
	}
	if (Array.isArray(childrenValue)) return childrenValue;
	return childrenValue == null ? [] : [childrenValue];
}

function assignSlotToConfig(
	slot: SlotModel,
	value: readonly unknown[] | unknown,
	childOpts: NodeToConfigOpts,
	out: Record<string, unknown>
): void {
	const meta = lookupFactorySlotMeta(childOpts, slot);
	if (isDerivedRole(meta?.delimiterRole) && meta?.delimiterRole !== 'preferred') return;
	const normalized = normalizeConfigSlotValue(slot, value, childOpts, meta);
	if (normalized !== undefined) {
		out[slot.key] = normalized;
	}
}

function isDerivedRole(role: DelimiterFacetRole | undefined): boolean {
	return role !== undefined && role !== 'input';
}

export function nodeToConfig(data: ReadNodeLike, opts: NodeToConfigOpts): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	const rec = data as unknown as Record<string, unknown>;
	const interior = opts.shownKind === undefined ? undefined : opts.interiorOf?.(opts.shownKind);
	const text = nodeText(data);
	const stored = storedSlotValues(rec, opts.accessorOf);
	const unprojected =
		interior !== undefined &&
		text !== undefined &&
		!interior.slots.some((slot) => stored.some(([key, value]) => key === storageKeyOf(slot.name) && value !== undefined));
	const parentKind = unprojected
		? opts.shownKind
		: data.$type !== undefined
			? (opts.kindNameFromId?.(data.$type) ?? String(data.$type))
			: undefined;
	const namedSlotEntries = stored.map(([key, value]): [string, unknown] => [key.slice(1), value]);
	if (unprojected) {
		for (const [name, value] of Object.entries(projectInterior(text!, interior, opts.shownKind!))) {
			if (value !== undefined && value !== false) namedSlotEntries.push([name, value]);
		}
	}
	for (const [k, v] of namedSlotEntries) {
		if (v === undefined) continue;
		if (!isIdentifierShapedFieldKey(k)) continue;
		if (!hasDeclaredFactorySlot(parentKind, k, opts)) continue;
		const slot = createNamedConfigSlotModel(parentKind, k, opts.factorySlots);
		const seat = seatForSlotValue(parentKind, k, v, opts);
		if (seat !== undefined && parentKind !== undefined) {
			projectSeatedSlot(seat, parentKind, slot, v, opts, out);
			continue;
		}
		assignSlotToConfig(slot, v, memberValueOpts(opts, parentKind, k), out);
	}
	return out;
}

export function emitValidatorMetrics(): void {
	if (!metricsEnabled) return;
	const backend: 'ts' | 'native' = process.env.SMTREE_BACKEND === 'native' ? 'native' : 'ts';
	dumpMetrics(backend);
}

export function dedupeMismatchesByContainment<T extends { entry?: string; start: number; end: number }>(
	mismatches: readonly T[]
): T[] {
	return mismatches.filter(
		(m, i) =>
			!mismatches.some(
				(n, j) =>
					j !== i && n.entry === m.entry && n.start >= m.start && n.end <= m.end && (n.start > m.start || n.end < m.end)
			)
	);
}

export function separatedListFactoryOptions(
	data: unknown,
	accessorOf: SlotAccessorOf,
	slots?: Record<string, FactorySlotMeta>,
	omitDefault = false
): { separator?: number; delimiter?: number } | undefined {
	if (data === null || typeof data !== 'object') return undefined;
	const stored = new Map(storedSlotValues(data, accessorOf));
	const delimiterValue = stored.get(storageKeyOf('delimiter'));
	const delimiter = typeof delimiterValue === 'number' ? delimiterValue : undefined;
	const option = Object.values(slots ?? {}).find((meta) => meta.separator !== undefined)?.separator;
	const read = option !== undefined && hasNumericType(data) && accessorOf(data.$type).separator ? listSeparatorOf(data) : undefined;
	const separator = typeof read === 'number' ? read : undefined;
	const options: { separator?: number; delimiter?: number } = {};
	if (separator !== undefined && !(omitDefault && separator === option?.default)) options.separator = separator;
	if (delimiter !== undefined) options.delimiter = delimiter;
	return Object.keys(options).length > 0 ? options : undefined;
}

export interface FactoryDispatchArtifacts {
	readonly factoryMap: Record<string, FactoryEntry>;
	readonly factoryShapes: Record<string, FactoryShape>;
	readonly fieldAliasMap: Record<string, Record<string, string>>;
	readonly factoryFields: Record<string, readonly string[]>;
	readonly factorySlots: Record<string, Record<string, FactorySlotMeta>>;
	readonly surface?: IrSurface;
	readonly omitOptionDefaults?: boolean;
}

export interface FactoryDispatchOpts {
	readonly cstNodeKindHint?: string;
	readonly firstNamedChildKindHint?: string;
	readonly namedChildKindHints?: readonly string[];
	readonly kindNameFromId?: (id: number) => string | undefined;
	readonly accessorOf: SlotAccessorOf;
	readonly tree?: TreeHandle;
	readonly hydrate?: Hydrate;
}

export function buildFactoryNodeFromReference(
	referenceData: ReadNodeLike,
	kind: string,
	artifacts: FactoryDispatchArtifacts,
	opts: FactoryDispatchOpts
): unknown | null {
	const { factoryMap, factoryShapes, fieldAliasMap, factoryFields, factorySlots, surface, omitOptionDefaults } =
		artifacts;
	const factory = factoryMap[kind];
	if (!factory) return null;
	const configOpts = {
		factoryMap,
		factoryShapes,
		fieldAliasMap,
		factoryFields,
		factorySlots,
		surface,
		omitOptionDefaults,
		cstNodeKindHint: opts.cstNodeKindHint,
		firstNamedChildKindHint: opts.firstNamedChildKindHint,
		namedChildKindHints: opts.namedChildKindHints,
		kindNameFromId: opts.kindNameFromId,
		accessorOf: opts.accessorOf,
		tree: opts.tree,
		hydrate: opts.hydrate
	} as NodeToConfigOpts;
	return buildWithFactory(referenceData, kind, factory, configOpts);
}
