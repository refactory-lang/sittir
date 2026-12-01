/**
 * Factory-storage validation — corpus → parse → read (wrapped tree,
 * same materialization rrp uses) → config object → factory() → compare
 * storage.
 *
 * Uses direct factory calls (via `_factoryMap`) to isolate the factory
 * API's own correctness from `from()` resolver bugs:
 * 1. Parse corpus source with tree-sitter.
 * 2. Walk the wrapped tree (rrp's own read path) and fully materialize
 *    each candidate node — this is the canonical "what a real parse+read
 *    produces" reference.
 * 3. Derive a factory config from that reference via `nodeToConfig`.
 * 4. Call the factory directly with that config (no `from()` resolver).
 * 5. Compare the factory-built node's storage against the reference,
 *    field by field, ignoring identity-only metadata.
 *
 * 6. Render the factory-built node, which carries no source identity,
 *    reparse it and compare its AST with the source's — reported apart
 *    from the storage comparison (`render`), so a factory-API defect and a
 *    render defect each fail on their own.
 */

import type { AnyUntypedNode, NodeTrivia } from '@sittir/types';
import { foldDisplays, isNode, listSeparatorOf, nodeText, placeOf, spanOf, spelledMember } from '@sittir/common/utils';
import type { TreeHandle } from '@sittir/common/utils';
import type { FactoryShape, FactorySlotMeta } from '../codegen-surface.ts';
import { load } from '../codegen-surface.ts';

const { storageKeyOf } = await load('modelNodeMap');
import { requireGrammarModule, type FactoryEntry } from '../grammar-internals.ts';
import { deriveRuleKinds } from './render-bodies.ts';

const { loadRawEntries } = await load('nodeTypesLoader');
import {
	loadCorpusEntries,
	loadLanguageForGrammar,
	treeParser,
	buildReadHandle,
	walkWrappedTree,
	materializeBuildInput,
	builtStorageOf,
	loadSlotAccessorOf,
	storedSlotValues,
	type SlotAccessorOf,
	readNodeOf,
	emitValidatorMetrics,
	loadNodeModel,
	dedupeMismatchesByContainment,
	findSpanNode,
	type TSNode,
	type TypedNode,
	type IrSurface,
	type ValidatorSkip,
	loadIrSurface,
	buildFactoryNodeFromReference,
	seatProjects,
	tableSides,
	type ReadNodeLike,
	loadScopedFactoryMap,
	loadNativeRender,
	loadKindNameFromId,
	loadStorageKindNameFromId,
	isLeafKind,
	FAILED_RUN,
	loadDelimiterSpellings,
	loadFlagTokens
} from './common.ts';
import { hostlessReason, loadRenderReparseContext, renderReparse, wrapRendered, type AstTolerance } from './read-render-parse.ts';
import {
	emptyBuiltRender,
	emptyBuiltRenderRun,
	finishBuiltRender,
	type BuiltRenderFailure,
	type BuiltRenderResult
} from './built-render.ts';
import { KindCases, type CasesByKind } from './kind-cases.ts';
import { leafTextDiff, leafTextsOf } from './leaf-text.ts';
import { sourceSpans } from '@sittir/common';
import { measureRoundtrip, type RoundtripProfile } from './roundtrip-profile.ts';

/**
 * Which factory surface a run builds through: `raw` calls each kind's raw
 * builder, where a hoisted child is an ordinary child; `ir` calls the
 * author-facing `ir` binding and its mount routes, projecting a hoisted child
 * by its seat, and counts only kinds bound on `ir`.
 */
export type FactorySurface = 'raw' | 'ir';

export interface ValidateFactoryStorageOptions {
	readonly surface?: FactorySurface;
	readonly profile?: RoundtripProfile;
	readonly onBuilt?: (built: AnyUntypedNode, at: { readonly kind: string; readonly entry: string }) => void;
}

/** Return the named tree-sitter child kinds for a parsed CST node, in source order. */
function namedChildKinds(node: TSNode): string[] {
	const kinds: string[] = [];
	for (let i = 0; i < node.childCount; i++) {
		const child = node.child(i);
		if (child?.isNamed) kinds.push(child.type);
	}
	return kinds;
}

// ---------------------------------------------------------------------------
// Storage comparison — the core new check
// ---------------------------------------------------------------------------

/**
 * Metadata/identity keys present on materialized-read or factory-built
 * nodes that are EXPECTED to differ (or be absent on one side) between an
 * independently-constructed factory node and the node a real parse+read
 * produced. Never part of the structural comparison.
 */
const IGNORED_NODE_KEYS = new Set([
	'$_layout',
	'$treeHandle',
	'$span',
	'$with',
	'$variant'
]);

function isComparableNode(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && '$type' in (v as Record<string, unknown>);
}

/** Shared context threaded through the recursive comparator. */
interface CompareCtx {
	readonly factoryShapes: Record<string, FactoryShape>;
	readonly kindNameFromId?: (id: number) => string | undefined;
	readonly derivedSlots: Record<string, ReadonlySet<string>>;
	readonly factorySlots?: Record<string, Record<string, FactorySlotMeta>>;
}

function kindOf(node: Record<string, unknown>, ctx: CompareCtx): string | undefined {
	const t = node.$type;
	if (typeof t === 'number') return ctx.kindNameFromId?.(t);
	if (typeof t === 'string') return t;
	return undefined;
}

/**
 * `true` only for a node whose OWN kind is a `'text'`-shape factory — the
 * one shape whose factory function actually sets `$text` (it takes a raw
 * source string). Every other shape ('config' / 'direct' / 'spread') never
 * populates `$text`, REGARDLESS of whether the node happens to have visible
 * `_<field>` structure — an empty container (e.g. `parameters` with zero
 * params) still omits `$text` on the factory side. A structure-based
 * heuristic (has-fields ⇒ no-text) misses exactly that empty-container case,
 * which is why this checks the factory shape directly instead.
 */
function isTextShapeNode(node: Record<string, unknown>, ctx: CompareCtx): boolean {
	const kind = kindOf(node, ctx);
	return kind !== undefined && ctx.factoryShapes[kind] === 'text';
}

/**
 * Storage-relevant keys on a node: `$type`, `$text` (only for `'text'`-shape
 * kinds — see `isTextShapeNode`), and dehoisted `_<field>` keys.
 */
function storageKeysOf(v: Record<string, unknown>, ctx: CompareCtx): string[] {
	const derived = ctx.derivedSlots[kindOf(v, ctx) ?? ''];
	return Object.keys(v).filter((k) => {
		if (IGNORED_NODE_KEYS.has(k) || derived?.has(k) === true) return false;
		if (k === '$text') return isTextShapeNode(v, ctx);
		return k === '$type' || k.startsWith('_');
	});
}

/** `true` when a storage value is absent in a way that should be tolerated
 * on the other side too (undefined, or an empty array — an omitted
 * optional/empty-array field is not a real divergence). */
function isEmptyStorageValue(v: unknown): boolean {
	return v === undefined || (Array.isArray(v) && v.length === 0);
}

function storageValueOf(node: Record<string, unknown>, key: string): unknown {
	return key === '$text' ? nodeText(node) : node[key];
}

/**
 * A bare scalar and a single-element array are the SAME storage value, not
 * a masked cardinality bug: the slot model owns arity and enforces it at
 * construction on both sides being compared here — the wrap/read layer
 * throws (`singular slot "x" requires one value; got array(len=2)`) and a
 * factory's own `nodeToConfig`/slot-normalization path enforces the same
 * slot model when building storage. Both the materialized reference and
 * the factory-built node have therefore already passed arity validation
 * for their kind's slots before reaching this comparator, so a scalar on
 * one side and a matching one-element array on the other is a
 * representational difference only (singular field vs. an unwrapped
 * array-of-one), never a genuine cardinality divergence — a factory that
 * built the wrong arity would already have failed upstream as a wrap/
 * factory error, not slipped through here. Coalescing them for comparison
 * mirrors this arity ownership rather than re-deriving it: this
 * comparator's job is value equality, not a second arity check.
 */
function compareStorageValue(expected: unknown, actual: unknown, path: string, ctx: CompareCtx): string | null {
	if (Array.isArray(expected) || Array.isArray(actual)) {
		const ea = Array.isArray(expected) ? expected : isEmptyStorageValue(expected) ? [] : [expected];
		const aa = Array.isArray(actual) ? actual : isEmptyStorageValue(actual) ? [] : [actual];
		if (ea.length !== aa.length) {
			return `${path}: array length ${ea.length} ≠ ${aa.length}`;
		}
		for (let i = 0; i < ea.length; i++) {
			const diff = compareStorageValue(ea[i], aa[i], `${path}[${i}]`, ctx);
			if (diff) return diff;
		}
		return null;
	}
	if (isComparableNode(expected) && isComparableNode(actual)) {
		return compareNodeStorage(expected, actual, path, ctx);
	}
	if (isComparableNode(expected) !== isComparableNode(actual)) {
		return `${path}: shape mismatch (node vs scalar) — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`;
	}
	if (expected !== actual) {
		return `${path}: value ${JSON.stringify(expected)} ≠ ${JSON.stringify(actual)}`;
	}
	return null;
}

function memberOf(node: Record<string, unknown>, key: string, ctx: CompareCtx): (value: unknown) => unknown {
	const spellings = Object.entries(ctx.factorySlots?.[kindOf(node, ctx) ?? ''] ?? {}).find(([name]) => storageKeyOf(name) === key)?.[1].spellings;
	return (value) => spelledMember(value, spellings);
}

function compareNodeStorage(
	expected: Record<string, unknown>,
	actual: Record<string, unknown>,
	path: string,
	ctx: CompareCtx
): string | null {
	const expectedKind = expected.$type;
	const actualKind = actual.$type;
	if (expectedKind !== actualKind) {
		return `${path || 'root'}: $type ${String(expectedKind)} ≠ ${String(actualKind)}`;
	}
	const expectedKeys = storageKeysOf(expected, ctx);
	const actualKeys = new Set(storageKeysOf(actual, ctx));
	const seen = new Set<string>();
	for (const key of expectedKeys) {
		if (key === '$type') continue;
		seen.add(key);
		const ev = storageValueOf(expected, key);
		if (!actualKeys.has(key)) {
			if (isEmptyStorageValue(ev)) continue;
			return `${path || 'root'}.${key}: missing on factory output`;
		}
		const member = memberOf(expected, key, ctx);
		const diff = compareStorageValue(member(ev), member(storageValueOf(actual, key)), `${path || 'root'}.${key}`, ctx);
		if (diff) return diff;
	}
	for (const key of actualKeys) {
		if (key === '$type' || seen.has(key)) continue;
		const av = storageValueOf(actual, key);
		if (isEmptyStorageValue(av)) continue;
		if (key === '_separator' && listSeparatorOf(expected) === av) continue;
		return `${path || 'root'}.${key}: unexpected extra field on factory output`;
	}
	return null;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface FactoryStorageResult {
	grammar: string;
	total: number;
	casesByKind: CasesByKind;
	pass: number;
	fail: number;
	skip: number;
	/**
	 * Storage-identity is now a single-tier check (see module doc comment),
	 * so this is always equal to `pass`. Kept as a distinct field for
	 * backward compatibility with callers (`commands.ts`, the JSON
	 * validation report) that display it alongside `read-render-parse`'s
	 * genuinely two-tier `astMatchPass`.
	 */
	astMatchPass: number;
	errors: {
		kind: string;
		entry?: string;
		message: string;
		input?: string;
		rendered?: string;
	}[];
	astMismatches: {
		kind: string;
		entry?: string;
		message: string;
		input?: string;
		rendered?: string;
		start: number;
		end: number;
	}[];
	skips: ValidatorSkip[];
	excluded: ValidatorSkip[];
	/** Each built node rendered and reparsed, its AST compared with the source's. */
	render: BuiltRenderResult;
}

const SOURCE_KEYS: ReadonlySet<string> = new Set(['$treeHandle', '$span']);

type SeatReader = (parent: Record<string, unknown>, key: string, value: unknown, item: unknown) => SeatReader | undefined;

function rebuildChildren(
	node: Record<string, unknown>,
	build: (node: Record<string, unknown>) => unknown,
	sides: (node: ReadNodeLike, rebuild: (read: unknown) => unknown) => NodeTrivia | undefined,
	takesText: (node: Record<string, unknown>) => boolean = () => false,
	top: SeatReader = () => undefined,
	reader: SeatReader = top
): Record<string, unknown> {
	const rebuild = (value: unknown, apart?: SeatReader): unknown => {
		if (Array.isArray(value)) return value.map((item) => rebuild(item));
		if (typeof value !== 'object' || value === null) return value;
		const comparable = isComparableNode(value);
		if (comparable && takesText(value as Record<string, unknown>)) {
			return apart !== undefined ? value : (build(value as Record<string, unknown>) ?? value);
		}
		const data = rebuildChildren(value as Record<string, unknown>, build, sides, takesText, top, apart ?? (comparable ? top : reader));
		if (!comparable || apart !== undefined) return data;
		return build(data) ?? data;
	};
	const slot = (key: string, value: unknown): unknown =>
		Array.isArray(value)
			? value.map((item) => rebuild(item, reader(node, key, value, item)))
			: rebuild(value, reader(node, key, value, value));
	const copy = Object.fromEntries(
		Object.entries(node).flatMap(([key, value]): [string, unknown][] =>
			SOURCE_KEYS.has(key) || key === '$_layout' ? [] : [[key, slot(key, value)]]
		)
	);
	const separator = isComparableNode(node) ? listSeparatorOf(node) : undefined;
	if (separator !== undefined && !('_separator' in copy)) copy['_separator'] = separator;
	const trivia = isComparableNode(node) ? sides(node as unknown as ReadNodeLike, rebuild) : undefined;
	return trivia === undefined ? copy : { ...copy, $_layout: { trivia } };
}

/** Whether `value` or any node under it carries the identity of a parsed source node. */
function carriesSource(value: unknown, accessorOf: SlotAccessorOf): boolean {
	if (Array.isArray(value)) return value.some((item) => carriesSource(item, accessorOf));
	if (typeof value !== 'object' || value === null) return false;
	if (placeOf(value) !== undefined) return true;
	const under = isNode(value) ? [...storedSlotValues(value, accessorOf).map(([, child]) => child), (value as { readonly $_layout?: unknown }).$_layout] : Object.values(value);
	return under.some((child) => carriesSource(child, accessorOf));
}

interface FactoryArtifacts {
	readonly factoryMap: Record<string, FactoryEntry>;
	readonly factoryShapes: Record<string, FactoryShape>;
	readonly fieldAliasMap: Record<string, Record<string, string>>;
	readonly factoryFields: Record<string, readonly string[]>;
	readonly factorySlots: Record<string, Record<string, FactorySlotMeta>>;
	readonly derivedSlots: Record<string, ReadonlySet<string>>;
	readonly kindNameFromId: (id: number) => string | undefined;
	readonly rebuildNameFromId: (id: number) => string | undefined;
	readonly readNode: Awaited<ReturnType<typeof readNodeOf>>;
}

async function loadFactoryModuleForGrammar(grammar: string): Promise<FactoryArtifacts | { readonly importFailure: string }> {
	try {
		const factoryModule = await requireGrammarModule(grammar, 'factories/raw.ts');
		const model = await loadNodeModel(grammar);
		const { factoryShapes, fieldAliasMap, factoryFields, factorySlots, derivedSlots } = model;
		const scopedMap = await loadScopedFactoryMap(grammar, factoryModule._factoryMap);
		const storageNameFromId = await loadStorageKindNameFromId(grammar);
		const displayNameFromId = await loadKindNameFromId(grammar);
		const types = await requireGrammarModule(grammar, 'types.ts');
		const folds = foldDisplays(
			[...(types.KIND_NAMES as ReadonlyMap<number, string>)].map(([id, storage]) => ({
				display: displayNameFromId(id),
				storage,
				terminal: isLeafKind(model, storage)
			}))
		);
		return {
			rebuildNameFromId: (id: number) => {
				const display = displayNameFromId(id);
				return scopedMap[display] !== undefined || folds.has(display) ? display : storageNameFromId(id);
			},
			factoryMap: scopedMap,
			factoryShapes,
			fieldAliasMap,
			factoryFields,
			factorySlots,
			derivedSlots,
			kindNameFromId: await loadStorageKindNameFromId(grammar),
			readNode: await readNodeOf(grammar)
		};
	} catch (e) {
		const importFailure = `[validate-factory-roundtrip] failed to load ${grammar} factory artifacts: ${e instanceof Error ? e.message : e}`;
		console.error(importFailure);
		return { importFailure };
	}
}

/**
 * Create a `Set` that deduplicates validation work on (kind, entry) pairs.
 * Each corpus entry that contains a kind is exercised exactly once — the
 * prior per-kind-only granularity hid real bugs: when the first corpus entry
 * happened to exercise a working shape, subsequent entries testing buggy
 * shapes (e.g. python `comparison_operator` with `not in` vs the chained
 * `a < b`) never ran. The (kind, entry) granularity keeps runtime bounded
 * while catching shape-specific bugs.
 *
 * @returns An empty Set keyed by `"${kind}\0${entryName}"` strings.
 */
function initKindEntryDeduplicator(): Set<string> {
	return new Set<string>();
}

function failedRun(grammar: string, errors: FactoryStorageResult['errors']): FactoryStorageResult {
	return {
		grammar,
		...FAILED_RUN,
		casesByKind: {},
		astMatchPass: 0,
		errors,
		astMismatches: [],
		skips: [],
		excluded: [],
		render: emptyBuiltRender()
	};
}

function buildFactoryUntypedNode(
	referenceData: AnyUntypedNode,
	renderedKind: string,
	cstNodeKindHint: string | undefined,
	firstNamedChildKindHint: string | undefined,
	namedChildKindHints: readonly string[],
	factoryMap: Record<string, FactoryEntry>,
	factoryShapes: Record<string, FactoryShape>,
	fieldAliasMap: Record<string, Record<string, string>>,
	factoryFields: Record<string, readonly string[]>,
	factorySlots: Record<string, Record<string, FactorySlotMeta>>,
	surface: IrSurface | undefined,
	entryName: string,
	inputSource: string,
	errors: {
		kind: string;
		entry?: string;
		message: string;
		input?: string;
		rendered?: string;
	}[],
	accessorOf: SlotAccessorOf,
	kindNameFromId?: (id: number) => string | undefined,
	tree?: TreeHandle
): AnyUntypedNode | null {
	const factory = factoryMap[renderedKind];
	if (!factory) return null;
	try {
		return buildFactoryNodeFromReference(
			referenceData,
			renderedKind,
			{ factoryMap, factoryShapes, fieldAliasMap, factoryFields, factorySlots, surface },
			{ cstNodeKindHint, firstNamedChildKindHint, namedChildKindHints, kindNameFromId, accessorOf, tree, placeText: tree !== undefined }
		) as AnyUntypedNode | null;
	} catch (e) {
		errors.push({
			kind: renderedKind,
			entry: entryName,
			message: `factory threw: ${(e as Error)?.message ?? String(e)}`,
			input: inputSource
		});
		return null;
	}
}

function release(node: unknown): void {
	(node as Partial<Disposable> | null)?.[Symbol.dispose]?.();
}

export async function validateFactoryStorage(
	grammar: string,
	backend: 'native' = 'native',
	options: ValidateFactoryStorageOptions = {}
): Promise<FactoryStorageResult> {
	using parser = treeParser(await loadLanguageForGrammar(grammar));

	loadRawEntries(grammar);
	const ruleKinds = deriveRuleKinds(grammar);
	const { delimiterTokens } = await loadNodeModel(grammar);

	const loaded = await loadFactoryModuleForGrammar(grammar);
	if ('importFailure' in loaded) return failedRun(grammar, [{ kind: '(factory-module-load)', message: loaded.importFailure }]);
	const { factoryMap, factoryShapes, fieldAliasMap, factoryFields, factorySlots, derivedSlots, kindNameFromId, rebuildNameFromId, readNode } = loaded;

	const accessorOf = await loadSlotAccessorOf(grammar);
	const surface = options.surface === 'ir' ? await loadIrSurface(grammar) : undefined;
	const surfaceOf = (kind: string): IrSurface | undefined => (surface?.entries[kind] === undefined ? undefined : surface);
	const seatReader =
		(inherited: IrSurface | undefined): SeatReader =>
		(parent, key, value, item) => {
			const parentKind = typeof parent.$type === 'number' ? kindNameFromId(parent.$type) : undefined;
			if (parentKind === undefined || !key.startsWith('_')) return undefined;
			const parentSurface = inherited ?? surfaceOf(parentKind);
			if (parentSurface === undefined) return undefined;
			return seatProjects(parentKind, key.slice(1), value, item, { accessorOf, kindNameFromId, surface: parentSurface })
				? seatReader(parentSurface)
				: undefined;
		};
	const renderReparseContext = await loadRenderReparseContext(grammar, parser, await loadNativeRender(grammar), options.profile);
	const { listSeparators } = await loadNodeModel(grammar);
	const delimiters = await loadDelimiterSpellings(grammar);
	const flags = await loadFlagTokens(grammar);
	const render = emptyBuiltRenderRun();

	const entries = loadCorpusEntries(grammar);
	const errors: {
		kind: string;
		entry?: string;
		message: string;
		input?: string;
		rendered?: string;
	}[] = [];
	const astMismatches: {
		kind: string;
		entry?: string;
		message: string;
		input?: string;
		rendered?: string;
		start: number;
		end: number;
	}[] = [];
	const testedPairs = initKindEntryDeduplicator();
	let pass = 0;
	const cases = new KindCases();
	const skips: ValidatorSkip[] = [];
	const excluded: ValidatorSkip[] = [];

	if (options.surface === 'ir' && surface === undefined)
		return failedRun(grammar, [...errors, { kind: '(ir-surface-load)', message: `[validate-factory-roundtrip] no ir module for '${grammar}'` }]);

	let readPathFailure: string | undefined;
	try {
		const probeHandle = await buildReadHandle(grammar, '');
		if (!probeHandle.read) {
			readPathFailure = `backend '${backend}' has no wrapped native read path (handle.read unavailable) — factory storage validation requires the native backend`;
		}
	} catch (e) {
		readPathFailure = `failed to build native read handle: ${(e as Error)?.message ?? e}`;
	}
	if (readPathFailure !== undefined)
		return failedRun(grammar, [...errors, { kind: '(read-tree-unavailable)', message: `[validate-factory-roundtrip] ${readPathFailure}` }]);

	for (const entry of entries) {
		using tree1 = parser.parse(entry.source);
		const spans = sourceSpans(entry.source);
		if (tree1.root.hasError) {
			excluded.push({ entry: entry.name, reason: 'parse-error', input: entry.source });
			continue;
		}

		// Same read path as read-render-parse: build the native read handle,
		// then walk the WRAPPED tree once. Every node arrives as its true
		// source kind, so no separate wrapper/effective-kind reconciliation
		// dance is needed (the old readUntypedNodeAt-based single-node read here
		// required exactly that, and its non-recursive nodeToConfig call
		// left child fields as unresolved stubs — the root cause of the
		// native node's "Missing field" errors once render was fixed
		// to use the native engine).
		const handle = await buildReadHandle(grammar, entry.source);
		const wrappedRoot = readNode(handle) as TypedNode;
		const candidatesByKind = new Map<string, { start: number; end: number; node: TypedNode }[]>();
		const seen = new Set<string>();
		walkWrappedTree(wrappedRoot, accessorOf, (w: TypedNode) => {
			const sourceKind = kindNameFromId(w.$type);
			if (sourceKind === undefined || !ruleKinds.has(sourceKind) || delimiterTokens.has(sourceKind)) return;
			if (surface !== undefined && surface.entries[sourceKind] === undefined) return;
			const span = spanOf(w);
			if (span == null) return;
			const dedup = `${sourceKind}@${span.start}:${span.end}`;
			if (seen.has(dedup)) return;
			seen.add(dedup);
			const list = candidatesByKind.get(sourceKind) ?? [];
			list.push({ start: span.start, end: span.end, node: w });
			candidatesByKind.set(sourceKind, list);
		});

		for (const [kind, candidates] of candidatesByKind) {
			for (const cand of candidates) {
				const pairKey = `${kind}\0${entry.name}`;
				if (testedPairs.has(pairKey)) continue;
				testedPairs.add(pairKey);
				cases.add(kind);
				options.profile?.candidate(entry.name, entry.source, kind, cand.start, cand.end);

				const indices = spans.toIndices(cand);
				const node1 = findSpanNode(tree1.root, indices.start, indices.end, kind, kindNameFromId);
				const inputSource = node1 ? node1.text : spans.slice(cand);

				// Canonical reference: what a real parse+read produces for
				// this node, fully materialized (no lazy stubs).
				// $text is handled per-node by the comparator itself (see
				// isTextShapeNode) rather than stripped here.
				const referenceData = measureRoundtrip(options.profile, 'copy', () => materializeBuildInput(cand.node, accessorOf));

				const cstNamedChildKinds = node1 ? namedChildKinds(node1) : [];

				const builder = rebuildNameFromId(cand.node.$type) ?? kind;
				if (factoryMap[builder] === undefined) {
					if (builder === kind) skips.push({ entry: entry.name, kind, reason: 'no-factory-data', input: inputSource });
					else errors.push({ kind, entry: entry.name, message: `rebuild: ${builder} has no builder`, input: inputSource });
					continue;
				}
				const factoryData = buildFactoryUntypedNode(
					referenceData,
					builder,
					node1?.type,
					cstNamedChildKinds[0],
					cstNamedChildKinds,
					factoryMap,
					factoryShapes,
					fieldAliasMap,
					factoryFields,
					factorySlots,
					surface,
					entry.name,
					inputSource,
					errors,
					accessorOf,
					rebuildNameFromId,
					handle
				);
				render.cases.add(kind);
				const renderFailure = (message: string, rendered?: string): BuiltRenderFailure => ({
					kind,
					entry: entry.name,
					message,
					input: inputSource,
					...(rendered === undefined ? {} : { rendered })
				});
				const buildInner = (node: Record<string, unknown>): unknown => {
					const innerKind = typeof node.$type === 'number' ? rebuildNameFromId(node.$type) : undefined;
					if (innerKind === undefined) return null;
					if (factoryMap[innerKind] === undefined && innerKind !== kindNameFromId(node.$type as number)) throw new Error(`${innerKind} has no builder`);
					return buildFactoryNodeFromReference(
						node,
						innerKind,
						{ factoryMap, factoryShapes, fieldAliasMap, factoryFields, factorySlots, surface: surfaceOf(innerKind) },
						{ kindNameFromId: rebuildNameFromId, accessorOf, tree: handle, placeText: true }
					);
				};
				const buildErrors: typeof errors = [];
				let builtTree: AnyUntypedNode | null = null;
				try {
					builtTree = measureRoundtrip(options.profile, 'build', () => {
						const takesText = (node: Record<string, unknown>): boolean => {
							const name = typeof node.$type === 'number' ? rebuildNameFromId(node.$type) : undefined;
							return name !== undefined && factoryShapes[name] === 'placed';
						};
						const root = referenceData as unknown as Record<string, unknown>;
						return buildFactoryUntypedNode(
							(takesText(root)
								? root
								: rebuildChildren(
										root,
										buildInner,
										(read, rebuild) => tableSides(read, accessorOf, rebuild),
										takesText,
										seatReader(undefined)
									)) as unknown as AnyUntypedNode,
							builder,
							node1?.type,
							cstNamedChildKinds[0],
							cstNamedChildKinds,
							factoryMap,
							factoryShapes,
							fieldAliasMap,
							factoryFields,
							factorySlots,
							surface,
							entry.name,
							inputSource,
							buildErrors,
							accessorOf,
							rebuildNameFromId,
							handle
						);
					});
				} catch (e) {
					buildErrors.push({ kind, message: `factory threw: ${(e as Error)?.message ?? String(e)}` });
				}
				if (builtTree !== null) options.onBuilt?.(builtTree, { kind, entry: entry.name });
				const leafDiff =
					builtTree === null
						? (buildErrors[0]?.message ?? 'no node built')
						: leafTextDiff(leafTextsOf(referenceData, accessorOf, rebuildNameFromId), leafTextsOf(builtTree, accessorOf, rebuildNameFromId));
				const hostless = wrapRendered('', kind, node1?.type ?? kind, renderReparseContext) === null;
				if (hostless) {
					render.cases.remove(kind);
					render.excluded.push({ entry: entry.name, kind, reason: hostlessReason(kind, node1?.type ?? kind, renderReparseContext), input: inputSource });
				} else if (builtTree === null) {
					render.errors.push(renderFailure(buildErrors[0]?.message ?? 'no node built'));
				} else if (carriesSource(builtTree, accessorOf)) {
					render.errors.push(renderFailure('built node carries source identity'));
				} else {
					try {
						const tolerance: AstTolerance = { listSeparators, tolerated: [], delimiters, flags, normalized: [], reordered: [] };
						const outcome = renderReparse(
							builtTree,
							kind,
							node1?.type ?? kind,
							node1,
							node1 !== null && node1.type === tree1.root.type,
							renderReparseContext,
							tolerance
						);
						if (outcome.status === 'excluded') {
							render.cases.remove(kind);
							render.excluded.push({ entry: entry.name, kind, reason: outcome.reason, input: inputSource });
						} else if (outcome.status === 'failed') {
							render.errors.push(renderFailure(outcome.message, outcome.rendered));
						} else {
							render.pass++;
							if (outcome.astDiff === null) {
								render.astMatchPass++;
								if (tolerance.tolerated.length > 0) render.separatorTolerated++;
								if (tolerance.normalized!.length > 0) render.spellingNormalized++;
								if (tolerance.reordered!.length > 0) render.flagReordered++;
							} else render.astMismatches.push(renderFailure(outcome.astDiff, outcome.rendered));
						}
					} catch (e) {
						render.errors.push(renderFailure(`render: ${(e as Error)?.message ?? String(e)}`));
					}
				}

				release(builtTree);
				if (leafDiff !== null) {
					errors.push({ kind, entry: entry.name, message: `rebuild: ${leafDiff}`, input: inputSource });
					release(factoryData);
					continue;
				}
				if (factoryData === null) continue;
				const diff = compareNodeStorage(
					referenceData as unknown as Record<string, unknown>,
					builtStorageOf(factoryData, accessorOf) as Record<string, unknown>,
					'',
					{ factoryShapes, kindNameFromId, derivedSlots, factorySlots }
				);
				release(factoryData);
				if (diff) {
					astMismatches.push({
						kind,
						entry: entry.name,
						message: diff,
						input: inputSource,
						start: cand.start,
						end: cand.end
					});
					continue;
				}

				pass++;
			}
		}
	}

	const total = cases.total;
	emitValidatorMetrics();
	return {
		grammar,
		total,
		casesByKind: cases.byKind(),
		pass,
		fail: total - pass - skips.length,
		skip: skips.length,
		astMatchPass: pass,
		errors,
		astMismatches: dedupeMismatchesByContainment(astMismatches),
		skips,
		excluded,
		render: finishBuiltRender(render)
	};
}

export function formatFactoryStorageReport(result: FactoryStorageResult): string {
	const lines: string[] = [];
	const icon = result.fail === 0 ? 'v' : 'x';
	lines.push(
		`  ${icon} ${result.pass}/${result.total} factory storage match (${result.skip} skipped, ${result.errors.length} errors)`
	);
	if (result.errors.length > 0) {
		for (const e of result.errors) {
			lines.push(`    x ${e.entry ? `${e.entry} (${e.kind})` : e.kind}: ${e.message}`);
			if (e.input) lines.push(`      source:   ${JSON.stringify(e.input)}`);
		}
	}
	if (result.astMismatches.length > 0) {
		for (const e of result.astMismatches.slice(0, 20)) {
			lines.push(`    ~ ${e.entry ? `${e.entry} (${e.kind})` : e.kind}: ${e.message}`);
			if (e.input) lines.push(`      source:   ${JSON.stringify(e.input)}`);
		}
		if (result.astMismatches.length > 20) {
			lines.push(`    … and ${result.astMismatches.length - 20} more`);
		}
	}
	const { render } = result;
	const renderFailures = [...render.errors, ...render.astMismatches];
	lines.push(
		`  ${renderFailures.length === 0 ? 'v' : 'x'} ${render.astMatchPass}/${render.total} built nodes render and reparse (${render.excluded.length} excluded)`
	);
	for (const e of renderFailures.slice(0, 20)) {
		lines.push(`    x ${e.entry} (${e.kind}): ${e.message}`);
		lines.push(`      source:   ${JSON.stringify(e.input)}`);
	}
	if (renderFailures.length > 20) lines.push(`    … and ${renderFailures.length - 20} more`);
	return lines.join('\n');
}
