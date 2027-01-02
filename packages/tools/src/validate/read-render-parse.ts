/**
 * Read-render-parse validation (Checks 6 & 7) — parse → readUntypedNode → render → parse.
 *
 * Uses tree-sitter test corpus files (downloaded from grammar repos) as
 * source fixtures. Each corpus entry is parsed'd, rendered, and
 * re-parsed. Structural match is checked.
 *
 * Requires web-tree-sitter + language WASM files.
 */

import { writeSync } from 'node:fs';

import type { AnyUntypedNode, NodeTrivia } from '@semmetree/types';
import { sourceSpans, type TriviaSides } from '@semmetree/common';
import {
	dataOf,
	nodeText,
	isCoordinate,
	isDataKey,
	isStorageKey,
	mapTriviaEntries,
	markEdited,
	hydrateStored,
	sidesOf,
	spanOf,
	recordOf,
	isArenaNode,
	toDetachedNodeData,
	type KindView,
	type NodeDataLayout
} from '@semmetree/common/utils';
import { deriveRuleKinds } from './render-bodies.ts';
import { load } from '../codegen-surface.ts';

const { loadRawEntries } = await load('nodeTypesLoader');
import {
	loadCorpusEntries,
	loadLanguageForGrammar,
	treeParser,
	FAILED_RUN,
	loadKindNameFromId,
	loadStorageKindNameFromId,
	buildKindToSupertypes,
	loadReparseHosts,
	setDerivedReparseHosts,
	wrapForReparse,
	readNodeOf,
	walkWrappedTree,
	materializeDetached,
	materializeShallow,
	type SlotAccessorOf,
	loadSlotAccessorOf,
	emitValidatorMetrics,
	loadNodeModel,
	dedupeMismatchesByContainment,
	findSpanNode,
	type LoadedNodeModel,
	type TSNode,
	type TreeParser,
	type TypedNode,
	type AccessorThrowRecord,
	type ValidatorSkip,
	loadAdoptingEngine,
	kindViewOf,
	sameSpelledMeaning,
	loadDelimiterSpellings,
	loadFlagTokens,
	type DelimiterSpelling,
	type FlagTokens,
	readRoot,
	validationStorage,
	disposeBuilt
} from './common.ts';
import { deriveReparseHosts } from './reparse-derive.ts';
import { requireGrammarModule } from '../grammar-internals.ts';
import { measureRoundtrip, type RoundtripProfile } from './roundtrip-profile.ts';

/**
 * The kinds that participate in variant() adoption (each override-defined
 * parent and every child kind it dispatches to), from the node model's
 * `polymorphVariants`. Every candidate is deep-read regardless; this set
 * only decides which candidates render inside a reparse wrapper. Empty
 * when the grammar has no variant adoption.
 */
/**
 * Owner-kind → visible variant child kinds, from the node model's
 * `polymorphVariants` (the same stamped fact `loadVariantAdoptedKinds`
 * reads). `call_expression` → {call_expression_call, …} etc. Used by
 * {@link astStructuralDiff} to treat semmetree's own group-lift layer as
 * transparent when the ORIGINAL parse came through an upstream
 * variant-aliased context that never had it.
 */
export async function loadVariantChildKindsByOwner(grammar: string): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
	const { polymorphVariants } = await loadNodeModel(grammar);
	const byOwner = new Map<string, ReadonlySet<string>>();
	for (const [parent, desc] of Object.entries(polymorphVariants)) {
		byOwner.set(parent, new Set(Object.keys(desc.childKind)));
	}
	return byOwner;
}

export async function loadVariantAdoptedKinds(grammar: string): Promise<ReadonlySet<string>> {
	const { polymorphVariants } = await loadNodeModel(grammar);
	const kinds = new Set<string>();
	for (const [parent, desc] of Object.entries(polymorphVariants)) {
		kinds.add(parent);
		for (const childKind of Object.keys(desc.childKind)) kinds.add(childKind);
	}
	return kinds;
}

/**
 * Find the first node of `kind` whose `startIndex` equals `offset`.
 * Used to locate the rendered fragment inside a reparse wrapper —
 * e.g. rust's `fn _f() { let _ = ${r}; }` wraps the rendered block
 * inside an outer `fn_item`'s block, so plain `findFirst(tree, 'block')`
 * returns the wrapper's body rather than the rendered one.
 */

/**
 * Locate the first parse defect (MISSING or ERROR node) in a re-parsed
 * tree and describe it as a cause signature: the broken construct, not
 * the entry that happened to contain it. Root-kind entries (source_file/
 * program/module) fail whenever ANY nested render is off, so bucketing
 * re-parse failures by entry kind measures blast radius, not defects —
 * this pins the actual divergence point instead.
 */
export function firstParseDefect(node: TSNode): string | null {
	if (node.isMissing) {
		return `MISSING "${node.type}" in ${node.parent?.type ?? 'root'}`;
	}
	if (node.isError) {
		const tokenHead = node.text.replace(/\s+/g, ' ');
		return `ERROR in ${node.parent?.type ?? 'root'} at "${tokenHead}"`;
	}
	for (let i = 0; i < node.childCount; i++) {
		const c = node.child(i);
		if (!c || !c.hasError) continue;
		const hit = firstParseDefect(c);
		if (hit) return hit;
	}
	return null;
}

/** The id a node reads as: its display id where it is a relaxed keyword, a fold's grammar kind or a copy that stands beside its source, else its grammar id. */
export type ReadIdentity = (node: TSNode) => number;

const grammarIdentity: ReadIdentity = (node) => node.grammarId;

export function readIdentityOf(model: Pick<LoadedNodeModel, 'relaxes' | 'folds' | 'besideSourceKindIds'>): ReadIdentity {
	return (node) => (model.relaxes(node) || model.folds.has(node.type) || model.besideSourceKindIds.has(node.grammarId) ? node.typeId : node.grammarId);
}

const isTarget = (node: TSNode, target: string | number, identity: ReadIdentity): boolean =>
	typeof target === 'number' ? identity(node) === target : node.type === target;

function findNodeAt(node: TSNode, kind: string | number, offset: number, identity: ReadIdentity): TSNode | null {
	if (isTarget(node, kind, identity) && node.startIndex === offset) return node;
	for (let i = 0; i < node.childCount; i++) {
		const c = node.child(i);
		if (!c) continue;
		// Quick prune: the rendered fragment must be inside this child's range.
		if (offset < c.startIndex || offset >= c.endIndex) continue;
		const hit = findNodeAt(c, kind, offset, identity);
		if (hit) return hit;
	}
	return null;
}

/**
 * Strict AST structural equality check between the original parse
 * and the reparsed-after-render parse. Anonymous tokens (delimiters,
 * keywords, operators) must match byte-exactly — that's how we catch
 * silently dropped content like `;` statement terminators, since
 * the renderer sometimes omits anonymous children that aren't
 * promoted into a named field. Named leaves must match in text too, so a
 * changed spelling or inserted character inside a leaf is a mismatch. Named
 * children with children recurse.
 *
 * Extras (comments) are not children here: they are compared once, at the
 * root, as one ordered sequence of (kind, text) over each subtree in source
 * order, so a comment seated under another parent keeps its bytes' verdict.
 *
 * Returns `null` if the subtrees match, otherwise a short human-
 * readable diff path explaining the first mismatch.
 */
function collectVisibleChildren(n: TSNode): TSNode[] {
	const out: TSNode[] = [];
	for (let i = 0; i < n.childCount; i++) {
		const c = n.child(i);
		if (!c) continue;
		if (c.isNamed && c.isExtra) continue;
		out.push(c);
	}
	return out;
}

type Extra = readonly [kind: string, text: string];

function extrasOf(n: TSNode, from = 0, out: Extra[] = []): Extra[] {
	if (n.endIndex <= from) return out;
	if (n.isNamed && n.isExtra) {
		if (n.startIndex >= from) out.push([n.type, n.text]);
		return out;
	}
	for (let i = 0; i < n.childCount; i++) {
		const c = n.child(i);
		if (c) extrasOf(c, from, out);
	}
	return out;
}

const countOf = (extras: readonly Extra[], [kind, text]: Extra): number => extras.filter(([k, t]) => k === kind && t === text).length;

function withoutOwnSideExtras(aExtras: readonly Extra[], bExtras: readonly Extra[], tolerance?: AstTolerance): readonly Extra[] {
	let kept = bExtras;
	for (const extra of tolerance?.ownSideExtras ?? []) {
		if (countOf(kept, extra) <= countOf(aExtras, extra)) continue;
		const at = kept.findIndex(([kind, text]) => kind === extra[0] && text === extra[1]);
		kept = kept.filter((_, i) => i !== at);
		tolerance!.tolerated.push(`own side ${extra[0]} ${JSON.stringify(extra[1])}`);
	}
	return kept;
}

function ownSideMiscount(root: TSNode, from: number, ownSideExtras: readonly Extra[]): string | undefined {
	const found = extrasOf(root, from);
	const extra = ownSideExtras.find((extra) => countOf(found, extra) !== countOf(ownSideExtras, extra));
	return extra === undefined ? undefined : `own side ${extra[0]} ${JSON.stringify(extra[1])} appears ${countOf(found, extra)} times in the reparse, not ${countOf(ownSideExtras, extra)}`;
}

function extrasDiff(a: TSNode, b: TSNode, tolerance?: AstTolerance): string | null {
	const aExtras = extrasOf(a);
	const bExtras = withoutOwnSideExtras(aExtras, extrasOf(b), tolerance);
	const at = aExtras.findIndex(([kind, text], i) => bExtras[i]?.[0] !== kind || bExtras[i]?.[1] !== text);
	if (at < 0 && aExtras.length === bExtras.length) return null;
	const show = (e: Extra | undefined): string => (e === undefined ? 'none' : `${e[0]} ${JSON.stringify(e[1])}`);
	const index = at < 0 ? Math.min(aExtras.length, bExtras.length) : at;
	return `extras[${index}]: ${show(aExtras[index])} ≠ ${show(bExtras[index])}`;
}

export interface ReadRenderParseMismatch {
	kind: string;
	entry?: string;
	message: string;
	input?: string;
	rendered?: string;
	start: number;
	end: number;
}

/**
 * What an AST compare accepts as semantically neutral, and the cases it
 * accepted: a list separator that is another of the separators its list may
 * hold (a list whose separator is chosen per instance, `listSeparators`),
 * which a node built without its source takes from the options.
 */
export interface AstTolerance {
	readonly listSeparators: Readonly<Record<string, readonly string[]>>;
	readonly tolerated: string[];
	readonly delimiters?: Readonly<Record<string, DelimiterSpelling>>;
	readonly flags?: Readonly<Record<string, FlagTokens>>;
	readonly normalized?: string[];
	readonly reordered?: string[];
	readonly ownSideExtras?: readonly Extra[];
	readonly admitsOnlyWhitespace?: ReadonlySet<string>;
}

export function ownRenderTolerance(delimiters: Readonly<Record<string, DelimiterSpelling>>, ownSideExtras: readonly Extra[]): AstTolerance {
	return { listSeparators: {}, tolerated: [], delimiters, normalized: [], ownSideExtras };
}

export function astStructuralDiff(
	a: TSNode,
	b: TSNode,
	path: string = '',
	variantChildKinds?: ReadonlyMap<string, ReadonlySet<string>>,
	tolerance?: AstTolerance,
	identity: ReadIdentity = grammarIdentity
): string | null {
	const structural = structuralDiff(a, b, path, variantChildKinds, tolerance, identity);
	return structural ?? (path === '' ? extrasDiff(a, b, tolerance) : null);
}

function flagKey(child: TSNode): string {
	return child.isNamed ? `named ${child.type}` : `anon ${child.text}`;
}

function flagReordered(a: TSNode, aChildren: readonly TSNode[], bChildren: readonly TSNode[], path: string, tolerance?: AstTolerance): TSNode[] | undefined {
	const flags = tolerance?.flags?.[a.type];
	if (flags === undefined) return undefined;
	const isFlag = (child: TSNode): boolean => (child.isNamed ? flags.named.has(child.type) : flags.anon.has(child.text));
	const slots = aChildren.flatMap((child, i) => (isFlag(child) ? [i] : []));
	if (slots.length < 2 || slots.some((i) => !isFlag(bChildren[i]!))) return undefined;
	if (bChildren.filter(isFlag).length !== slots.length) return undefined;
	const wanted = slots.map((i) => flagKey(aChildren[i]!));
	const pool = slots.map((i) => bChildren[i]!);
	if (wanted.every((key, j) => key === flagKey(pool[j]!))) return undefined;
	const ordered: TSNode[] = [];
	for (const key of wanted) {
		const at = pool.findIndex((child) => flagKey(child) === key);
		if (at < 0) return undefined;
		ordered.push(pool.splice(at, 1)[0]!);
	}
	const out = [...bChildren];
	slots.forEach((i, j) => (out[i] = ordered[j]!));
	tolerance?.reordered?.push(`${path || a.type}: flags ${slots.map((i) => flagKey(bChildren[i]!).replace(/^\w+ /, '')).join(' ')} reordered to ${wanted.map((key) => key.replace(/^\w+ /, '')).join(' ')}`);
	return out;
}

function structuralDiff(
	a: TSNode,
	b: TSNode,
	path: string = '',
	variantChildKinds?: ReadonlyMap<string, ReadonlySet<string>>,
	tolerance?: AstTolerance,
	identity: ReadIdentity = grammarIdentity
): string | null {
	if (identity(a) !== identity(b)) {
		return `${path || 'root'}: grammar type ${a.grammarType} ≠ ${b.grammarType}`;
	}
	if (a.isNamed && a.childCount === 0 && b.childCount === 0 && a.text !== b.text) {
		const delimiter = tolerance?.delimiters?.[a.type];
		if (delimiter !== undefined && sameSpelledMeaning(a.text, b.text, a.type, delimiter)) {
			tolerance?.normalized?.push(`${path || a.type}: spelling ${JSON.stringify(a.text)} ≠ ${JSON.stringify(b.text)}`);
			return null;
		}
		if (tolerance?.admitsOnlyWhitespace?.has(a.type) === true) {
			tolerance.normalized?.push(`${path || a.type}: whitespace ${JSON.stringify(a.text)} ≠ ${JSON.stringify(b.text)}`);
			return null;
		}
		return `${path || a.type}: text ${JSON.stringify(a.text)} ≠ ${JSON.stringify(b.text)}`;
	}
	const aChildren = collectVisibleChildren(a);
	let bChildren = collectVisibleChildren(b);
	// Group-lift transparency: semmetree's enrich lifts choice arms of canonical
	// rules into visible variant children (`call_expression` parses as
	// `(call_expression (call_expression_call …))`; `parenthesized_expression`
	// keeps its parens and carries the lifted arm BETWEEN them). Upstream
	// variant-aliased contexts — decorator calls/parens, type_query's
	// `typeof import(…)` — are separate flat rules DISPLAYED under the same
	// canonical name, so the original parse has the arm's children inline
	// while the reparse (always routed through the canonical rule by the
	// wrapper) carries the lift layer. Splice each reparse-side variant child
	// open in place when the original has no child of that kind; the arm's
	// actual children are still compared exactly. The catalog comes from the
	// node model's stamped `polymorphVariants`, not name convention. Only the
	// b side can carry an unmatched layer — wrappers never route through
	// upstream variant contexts. Repeat owners where BOTH sides carry the
	// variant kind (class_body's class_body_method children) are untouched.
	const ownedVariants = variantChildKinds?.get(b.type);
	if (ownedVariants) {
		const aTypes = new Set(aChildren.map((c) => c.type));
		if (bChildren.some((c) => ownedVariants.has(c.type) && !aTypes.has(c.type))) {
			bChildren = bChildren.flatMap((c) =>
				ownedVariants.has(c.type) && !aTypes.has(c.type) ? collectVisibleChildren(c) : [c]
			);
		}
	}
	// Reparse-side-only trailing zero-width marker tolerance: external-scanner
	// markers like typescript's automatic_semicolon are zero-width and fire
	// based on lookahead context (that is what ASI is). A synthetic reparse
	// wrapper ends at EOF, a context the original corpus position may not
	// have had, so the reparsed node can gain a trailing marker the original
	// lacked — e.g. a bare `{}` statement_block at EOF absorbs an
	// automatic_semicolon child that the same bytes mid-class do not.
	// Tolerating it is byte-safe: a zero-width child adds no content, and
	// every other child is still compared exactly. The OPPOSITE direction
	// (original had the marker, reparse lacks it) stays a failure — there the
	// marker's rendered text (e.g. "\n") was dropped, which is real content
	// loss. Reproducing the not-at-EOF context in the wrapper instead (by
	// appending `;`) is not an option: the trailing `;` suppresses the
	// legitimately-regained markers of entries whose ORIGINAL ends in one,
	// and can even flip which grammar arm the fragment parses into.
	if (bChildren.length === aChildren.length + 1) {
		const extra = bChildren[bChildren.length - 1]!;
		if (extra.startIndex === extra.endIndex) bChildren.pop();
	}
	if (aChildren.length === bChildren.length) bChildren = flagReordered(a, aChildren, bChildren, path, tolerance) ?? bChildren;
	if (aChildren.length !== bChildren.length) {
		const aDesc = aChildren.map((c) => (c.isNamed ? c.type : JSON.stringify(c.text))).join(',');
		const bDesc = bChildren.map((c) => (c.isNamed ? c.type : JSON.stringify(c.text))).join(',');
		return `${path || a.type}: childCount ${aChildren.length} ≠ ${bChildren.length} [${aDesc}] vs [${bDesc}]`;
	}
	for (let i = 0; i < aChildren.length; i++) {
		const ac = aChildren[i]!;
		const bc = bChildren[i]!;
		if (ac.isNamed !== bc.isNamed) {
			return `${path || a.type}[${i}]: named flag ${ac.isNamed} ≠ ${bc.isNamed}`;
		}
		if (!ac.isNamed) {
			// Anonymous token — compare text directly.
			if (ac.text !== bc.text) {
				const separators = tolerance?.listSeparators[a.type];
				if (separators?.includes(ac.text) && separators.includes(bc.text)) {
					tolerance?.tolerated.push(`${path || a.type}[${i}]: separator ${JSON.stringify(ac.text)} ≠ ${JSON.stringify(bc.text)}`);
					continue;
				}
				return `${path || a.type}[${i}]: anon ${JSON.stringify(ac.text)} ≠ ${JSON.stringify(bc.text)}`;
			}
			continue;
		}
		// Named child — recurse.
		const sub = structuralDiff(ac, bc, `${path || a.type}[${i}].${ac.type}`, variantChildKinds, tolerance, identity);
		if (sub) return sub;
	}
	return null;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface ReadRenderParseResult {
	grammar: string;
	total: number;
	pass: number;
	fail: number;
	skip: number;
	/**
	 * Strict-structural pass count — entries where every tested kind
	 * round-tripped AND the reparsed AST matches the original parse
	 * byte-exactly on anonymous tokens. This is a subset of `pass`
	 * (kind-found is the weaker invariant). Used to catch silently
	 * dropped content like `;` terminators that the renderer omits
	 * because the token isn't routed to a named field.
	 */
	astMatchPass: number;
	errors: {
		name: string;
		message: string;
		input?: string;
		rendered?: string;
	}[];
	/** Structural mismatches — distinct from render / reparse errors. */
	astMismatches: ReadRenderParseMismatch[];
	foldedMismatches: ReadRenderParseMismatch[];
	skips: ValidatorSkip[];
	excluded: ValidatorSkip[];
	trivia: ValidatorSkip[];
	spellingNormalized: SpellingNormalizedCandidate[];
	flagReordered: FlagReorderedCandidate[];
}

export interface FlagReorderedCandidate {
	readonly entry: string;
	readonly kind: string;
	readonly input: string;
	readonly rendered: string;
	readonly reorders: readonly string[];
}

export interface SpellingNormalizedCandidate {
	readonly entry: string;
	readonly kind: string;
	readonly input: string;
	readonly rendered: string;
	readonly spellings: readonly string[];
}

export function leadingTriviaRenderedWidth(
	data: AnyUntypedNode,
	render: (node: AnyUntypedNode) => string,
	triviaOf: (node: object) => NodeTrivia | undefined,
	accessorOf: SlotAccessorOf
): number {
	if (recordOf(data) !== undefined) return 0;
	const rendered = (node: AnyUntypedNode): string => render(node).trimEnd();
	const withLeading = (node: AnyUntypedNode, leading: readonly unknown[], data: AnyUntypedNode = node): AnyUntypedNode =>
		markEdited({ ...storageOf(data, accessorOf), $_layout: { ...node.$_layout, trivia: { ...triviaOf(node), leading } } } as AnyUntypedNode);
	const childSlots = (node: AnyUntypedNode): { key: string; index: number | undefined; child: AnyUntypedNode }[] =>
		Object.entries(node).flatMap(([key, value]) =>
			isDataKey(key) && key !== '$_layout'
				? (Array.isArray(value) ? value.map((child, index) => ({ key, index, child })) : [{ key, index: undefined, child: value }]).filter(
						(slot): slot is { key: string; index: number | undefined; child: AnyUntypedNode } => typeof slot.child === 'object' && slot.child !== null && '$type' in slot.child
					)
				: []
		);
	const replaceChild = (node: AnyUntypedNode, slot: { key: string; index: number | undefined }, child: AnyUntypedNode): AnyUntypedNode => {
		const value = (node as unknown as Record<string, unknown>)[slot.key];
		const replaced = slot.index === undefined ? child : (value as unknown[]).map((item, index) => (index === slot.index ? child : item));
		return withLeading(node, triviaOf(node)?.leading ?? [], { ...node, [slot.key]: replaced } as AnyUntypedNode);
	};
	const hasLeading = (node: AnyUntypedNode): boolean =>
		(triviaOf(node)?.leading?.length ?? 0) > 0 || childSlots(node).some((slot) => hasLeading(slot.child));

	const measured = rendered(data);
	const stored = dataOf(data) as AnyUntypedNode;
	let current = measured;
	let stripped = false;
	const strip = (node: AnyUntypedNode, rebuild: (inner: AnyUntypedNode) => AnyUntypedNode): void => {
		const own = triviaOf(node)?.leading;
		const bare = own !== undefined && own.length > 0 ? withLeading(node, []) : node;
		if (bare !== node) {
			current = rendered(rebuild(bare));
			stripped = true;
		}
		for (const slot of childSlots(bare)) {
			if (!hasLeading(slot.child)) continue;
			const probe = rebuild(replaceChild(bare, slot, withLeading(slot.child, [])));
			const probed = rendered(probe);
			if (probed !== current && commonPrefixLength(current, probed) === 0) {
				strip(slot.child, (inner) => rebuild(replaceChild(bare, slot, inner)));
				return;
			}
		}
	};
	strip(stored, (inner) => inner);
	if (!stripped) return 0;
	const body = current.trimStart();
	const line = body.split('\n')[0]!;
	const indent = current.length - body.length;
	for (let at = indent; at <= measured.length - line.length; at++) {
		if (measured.startsWith(line, at) && (at === 0 || /\s/.test(measured[at - 1]!))) return at - indent;
	}
	return measured.length - current.length;
}

function storageOf(node: AnyUntypedNode, accessorOf: SlotAccessorOf): AnyUntypedNode {
	return isCoordinate(node) ? materializeShallow(hydrateStored(node), accessorOf) : node;
}

function commonPrefixLength(a: string, b: string): number {
	let at = 0;
	while (at < a.length && at < b.length && a[at] === b[at]) at++;
	return at;
}

/**
 * A render fixture's input, detached from the engine that read it: the
 * node the render itself sends, unfolded (`toDetachedNodeData`,
 * through `view`, the view the render read), which names no tree. A
 * storage-less trivia entry keeps only its text and its kind,
 * `{ $type, $text }`, an ERROR's in-line adjacency (`$before`, `$after`)
 * kept beside it. A node's list slots' stored layout (`$_layout.slots`) and
 * a list's own trailing choice (`$_layout.trailing`) travel as they are; a
 * root's flanks don't, so its edges are its options'.
 */
export function selfContainedRenderInput(data: unknown, view: KindView): unknown {
	const hasStorage = (record: Record<string, unknown>): boolean => Object.keys(record).some(isStorageKey);
	const walkTrivia = (entries: readonly unknown[]): unknown[] =>
		entries.map((entry) => {
			if (entry === null || typeof entry !== 'object' || hasStorage(entry as Record<string, unknown>)) return walk(entry);
			const record = entry as Record<string, unknown>;
			const text = nodeText(record);
			if (text === undefined) return walk(entry);
			return {
				...(typeof record.$type === 'number' ? { $type: record.$type } : {}),
				$text: text,
				...(typeof record.$before === 'string' ? { $before: record.$before } : {}),
				...(typeof record.$after === 'string' ? { $after: record.$after } : {})
			};
		});
	const layoutOf = (layout: NodeDataLayout): Record<string, unknown> => ({
		...(layout.trivia === undefined ? {} : { trivia: mapTriviaEntries(layout.trivia as TriviaSides<unknown>, walkTrivia) }),
		...(layout.slots === undefined ? {} : { slots: layout.slots }),
		...(layout.trailing === undefined ? {} : { trailing: layout.trailing }),
		...(layout.changed === undefined ? {} : { changed: layout.changed }),
		...(layout.units === undefined ? {} : { units: layout.units.map((unit) => ({ ...(unit as object), ...mapTriviaEntries(unit as TriviaSides<unknown>, walkTrivia) })) })
	});
	const walk = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(walk);
		if (value === null || typeof value !== 'object') return value;
		const out: Record<string, unknown> = {};
		for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
			if (key === '$_layout') out.$_layout = layoutOf(raw as NodeDataLayout);
			else out[key] = isStorageKey(key) ? walk(raw) : raw;
		}
		return out;
	};
	return walk(toDetachedNodeData(data as AnyUntypedNode, view));
}

/**
 * Locate the reparsed target node at the exact byte offset where the rendered
 * fragment was spliced into the wrapper.
 *
 * @remarks
 * Without offset-based lookup, `findFirst(tree2, kind)` matches the wrapper's
 * own outer block / let / expression (e.g. rust's `fn _f() { let _ = ${r}; }`
 * wraps an expression in an outer `block`, making the first `block` found the
 * wrapper's body rather than the rendered fragment).
 *
 * `offsetAdjust` shifts the lookup past a candidate's own leading trivia
 * (comments etc. rendered before its content) — the wrapper splices in the
 * FULL `rendered` string (trivia included), so the candidate's own node in
 * the reparsed tree starts `offsetAdjust` bytes after the splice point, not
 * at it. Pass `leadingTriviaRenderedWidth(data, render)` for this; 0 when
 * the candidate has no leading trivia (the common case, no-op).
 *
 * @param root - The root of the reparsed tree-sitter tree after rendering.
 * @param targetKind - The kind to search for: a grammar id (what separates a named rule from the keyword token of the same name), or a tree-sitter kind name.
 * @param wrapped - The wrap result carrying the splice offset.
 * @param offsetAdjust - Bytes to skip past the candidate's own leading trivia.
 * @returns The TSNode at the rendered offset, or null if not found.
 */
export function findReparsedNodeAtOffset(
	root: TSNode,
	targetKind: string | number,
	wrapped: { text: string; offset: number; at?: (renderedOffset: number) => number },
	offsetAdjust = 0,
	identity: ReadIdentity = grammarIdentity
): TSNode | null {
	const adjusted = findNodeAt(root, targetKind, wrapped.at?.(offsetAdjust) ?? wrapped.offset + offsetAdjust, identity);
	if (adjusted !== null) return adjusted;
	const plain = offsetAdjust === 0 ? null : findNodeAt(root, targetKind, wrapped.offset, identity);
	if (plain !== null) return plain;
	let lead = wrapped.offset;
	while (lead > 0 && /\s/.test(wrapped.text[lead - 1] ?? 'x')) lead--;
	for (let at = lead; at < wrapped.offset; at++) {
		const hit = findNodeAt(root, targetKind, at, identity);
		if (hit !== null && hit.endIndex > wrapped.offset) return hit;
	}
	return null;
}

/**
 * Run read-render-parse validation for a grammar using corpus fixtures.
 */
/**
 * Parity-fixture capture — a single render + reparse pair as seen
 * by the validator. Shape matches spec 012 T045 / data-model.md §6.
 *
 * Populated only when the caller supplies `onFixture` in the options
 * bag. Each successful kind probe (render OK, re-parse OK, AST match
 * OK) emits one `RenderFixture` + one `RoundTripFixture` — the
 * former for byte-identical render parity (SC-001a), the latter for
 * end-to-end semantic parity (SC-001b).
 */
export interface RenderFixture {
	kind: 'render';
	grammar: string;
	/** The kind the fixture renders, by name. */
	pattern: string;
	/** UntypedNode input — the deep-read result from readNode, made
	 *  self-contained by `selfContainedRenderInput` so the engine's render
	 *  can take it in any process. Serialized to JSON verbatim. */
	input: unknown;
	/** The bytes the engine rendered for `input` when the fixture was
	 *  captured; the parity gate asserts a fresh render reproduces them. */
	expectedOutput: string;
	source: string;
}

export interface RoundTripFixture {
	kind: 'roundtrip';
	grammar: string;
	/** Original source text for the probed node. */
	sourceIn: string;
	/** The kind name — functions as the ast-grep-style pattern
	 *  ("match anything of this kind"). No actual edits are applied
	 *  at MVP; the fixture exists to anchor full-pipeline parity. */
	pattern: string;
	/** Edit spec list — empty at MVP (render-only reparse probe). Kept
	 *  in the schema for future fixtures. */
	edits: readonly unknown[];
	/** Expected source after render (equals `sourceIn` for render-only
	 *  render-parse probes that match byte-for-byte; may differ when render
	 *  normalizes whitespace). */
	expectedSourceOut: string;
	/** S-expression serialization of the re-parsed SUBTREE rooted at
	 *  `pattern` (`node2.toString()` on the web-tree-sitter side). The
	 *  subtree comes from parsing `wrappedText` and locating the node
	 *  at `wrappedOffset`. Cross-engine parity harnesses reproduce it
	 *  by parsing `wrappedText` with their own tree-sitter binding. */
	expectedReparseTree: string;
	/** The rendered fragment wrapped in a supertype / direct-kind
	 *  reparse context so tree-sitter can parse it (bare fragments
	 *  like `"pub"` alone don't parse). Captured by the TS validator's
	 *  `wrapForReparse` — the SAME text the TS side reparsed. */
	wrappedText: string;
	/** Byte offset within `wrappedText` where the rendered fragment
	 *  was spliced in. Parity harnesses use this to locate the
	 *  subtree to compare against `expectedReparseTree`. */
	wrappedOffset: number;
}

export type ParityFixture = RenderFixture | RoundTripFixture;

export interface ValidateReadRenderParseOptions {
	profile?: RoundtripProfile;
	/** Called once per successfully validated kind — emits a
	 *  `RenderFixture` then a `RoundTripFixture`. When omitted,
	 *  validator runs its normal pass/fail accounting without
	 *  fixture capture (zero added cost). */
	onFixture?: (fx: ParityFixture) => void;
	/** Backend to use for `buildReadHandle`. When provided, takes
	 *  precedence over `process.env.SMTREE_BACKEND`. */
	backend?: 'native';
	/** When true, deep-read ALL named kinds (not just variant-adopted).
	 *  Exercises full recursive materialization before render. */
	recursive?: boolean;
	/** Optional failure tap for debugging / replay tools. Called with the
	 *  first available per-candidate failure context before it is
	 *  collapsed into the public `errors[]` summary. */
	onFailure?: (failure: ReadRenderParseFailure) => void;
	/** Stop the validator after the first tapped failure. Intended for
	 *  replay tooling, not normal summary runs. */
	stopOnFirstFailure?: boolean;
}

export interface ReadRenderParseFailure {
	grammar: string;
	backend: 'native';
	recursive: boolean;
	entryName: string;
	entrySource: string;
	kind: string;
	renderedKind: string;
	targetKind: string;
	range: { start: number; end: number };
	input?: string;
	rendered?: string;
	message: string;
}

/** What rendering a node and reparsing it needs from its grammar: the parser, the native render, and the reparse wrappers. */
export interface RenderReparseContext {
	readonly profile?: RoundtripProfile;
	readonly grammar: string;
	readonly parser: TreeParser;
	readonly render: (node: AnyUntypedNode) => string;
	readonly triviaOf: (node: object) => NodeTrivia | undefined;
	readonly kindToSupertypes: ReturnType<typeof buildKindToSupertypes>;
	readonly adoptedVariantKinds: ReadonlySet<string>;
	readonly root: Awaited<ReturnType<typeof loadNodeModel>>['root'];
	readonly variantChildKinds: ReadonlyMap<string, ReadonlySet<string>>;
	readonly visibleKinds: ReadonlySet<string>;
	readonly readIdentity: ReadIdentity;
	readonly placements: ReadonlyMap<string, Placement>;
	readonly accessorOf: SlotAccessorOf;
	readonly folds: ReadonlyMap<string, readonly string[]>;
	readonly foldedKindIds: ReadonlyMap<string, number>;
}

/** Where a split kind sits: the nearest ancestor that is no split rule, and the source around the kind inside it. */
export interface Placement {
	readonly kind: string;
	readonly display: string;
	readonly prefix: string;
	readonly suffix: string;
}

/**
 * How a node's render-and-reparse ended: excluded (no reparse wrapper for its
 * kind, or an empty render), failed (the reparse has an error, or the kind is
 * not at the rendered offset), or round-tripped, with the AST difference from
 * `source` when one is given.
 */
export type RenderReparseOutcome =
	| { readonly status: 'excluded'; readonly reason: 'no-reparse-wrapper' | 'hidden-kind' | 'empty-render'; readonly rendered: string }
	| { readonly status: 'failed'; readonly message: string; readonly rendered: string }
	| {
			readonly status: 'round-trip';
			readonly rendered: string;
			readonly wrapped: NonNullable<ReturnType<typeof wrapForReparse>>;
			readonly reparsedTree?: string;
			readonly astDiff: string | null;
	  };

/** `rendered` inside its kind's reparse host, or, for a split kind with no host of its own, inside its placement's owner. */
export function wrapRendered(
	rendered: string,
	renderedKind: string,
	targetKind: string,
	ctx: Pick<RenderReparseContext, 'grammar' | 'kindToSupertypes' | 'adoptedVariantKinds' | 'root' | 'placements' | 'parser'>
): ReturnType<typeof wrapForReparse> {
	const wrap = (text: string, kind: string, target: string) =>
		wrapForReparse(text, kind, ctx.grammar, ctx.kindToSupertypes, {
			adoptedVariantKinds: ctx.adoptedVariantKinds,
			targetKind: target,
			root: ctx.root,
			parse: (source) => ctx.parser.parse(source)
		});
	const direct = wrap(rendered, renderedKind, targetKind);
	const placement = ctx.placements.get(renderedKind);
	if (direct !== null || placement === undefined) return direct;
	const placed = wrap(`${placement.prefix}${rendered}${placement.suffix}`, placement.kind, placement.display);
	return placed === null ? null : { text: placed.text, offset: placed.offset + placement.prefix.length };
}

export function reparseHostKind(renderedKind: string, source: TSNode | null, ctx: Pick<RenderReparseContext, 'folds' | 'foldedKindIds'>): string {
	return (source === null ? undefined : ctx.folds.get(renderedKind)?.find((kind) => ctx.foldedKindIds.get(kind) === source.grammarId)) ?? renderedKind;
}

export function candidateData(data: AnyUntypedNode, triviaOf: (node: object) => NodeTrivia | undefined): AnyUntypedNode {
	const record = recordOf(data) !== undefined;
	if (record && !isArenaNode(data)) return data;
	const trivia = triviaOf(data);
	if (trivia?.leading === undefined && trivia?.trailing === undefined) return data;
	if (record) return (data as unknown as { readonly $trivia: { with(sides: NodeTrivia): AnyUntypedNode } }).$trivia.with({ leading: [], trailing: [] });
	const stored = dataOf(data) as AnyUntypedNode;
	return markEdited({ ...stored, $_layout: { ...stored.$_layout, trivia: { ...trivia, leading: [], trailing: [] } } } as AnyUntypedNode);
}

/**
 * Render `data` with the native engine, reparse the text inside its kind's
 * reparse wrapper, find the reparsed node of `targetKind` (or `renderedKind`)
 * at the rendered offset (the root when `treeRoot`), and compare its AST with
 * `source`. A render that throws propagates. `dumpLabel` turns on the render
 * and reparse dumps for one entry.
 */
export type OwnRender = () => string;

function pastLeadingExtras(root: TSNode, offset: number): number {
	let at = offset;
	let node = root.firstChildForIndex(at);
	while (node !== null) {
		if (node.isExtra) {
			at = node.endIndex;
			node = root.firstChildForIndex(at);
		} else if (node.startIndex < at) node = node.firstChildForIndex(at);
		else return node.startIndex;
	}
	return at;
}

export function renderReparse(
	data: AnyUntypedNode | OwnRender,
	renderedKind: string,
	targetKind: string,
	source: TSNode | null,
	treeRoot: boolean,
	ctx: RenderReparseContext,
	tolerance?: AstTolerance,
	dumpLabel?: string,
	printReparsed = false
): RenderReparseOutcome {
	const given = data;
	let copy: AnyUntypedNode | undefined;
	using _releasesCopy = { [Symbol.dispose]: () => disposeBuilt(copy) };
	const rendered = measureRoundtrip(ctx.profile, 'render', () => {
		if (typeof data === 'function') return data();
		const candidate = candidateData(data, ctx.triviaOf);
		if (candidate !== data) data = copy = candidate;
		return ctx.render(data);
	});
	ctx.profile?.output(renderedKind, targetKind, rendered);
	if (dumpLabel !== undefined) {
		writeSync(2, `[dump-render] ${dumpLabel} data=${JSON.stringify(typeof given !== 'function' && recordOf(given) !== undefined ? (given as unknown as { $snapshot(): unknown }).$snapshot() : data)}\n`);
		writeSync(2, `[dump-render] ${dumpLabel} rendered=${JSON.stringify(rendered)}\n`);
	}
	const hostKind = reparseHostKind(renderedKind, source, ctx);
	const wrapped = wrapRendered(rendered, hostKind, targetKind, ctx);
	if (wrapped === null) return { status: 'excluded', reason: hostlessReason(hostKind, targetKind, ctx), rendered };
	if (rendered.trim() === '') return { status: 'excluded', reason: 'empty-render', rendered };
	using tree2 = measureRoundtrip(ctx.profile, 'parse', () => ctx.parser.parse(wrapped.text));
	if (dumpLabel !== undefined) {
		writeSync(
			2,
			`[dump-reparse] ${dumpLabel} hasError=${tree2.root.hasError} wrappedText=${JSON.stringify(wrapped.text)} sexp=${JSON.stringify(tree2.root.toString().slice(0, 300))}\n`
		);
	}
	if (tree2.root.hasError) {
		return { status: 'failed', message: `re-parse error [${firstParseDefect(tree2.root) ?? 'unlocated'}]`, rendered };
	}
	const triviaOffsetAdjust = typeof data === 'function' ? 0 : leadingTriviaRenderedWidth(data, ctx.render, ctx.triviaOf, ctx.accessorOf);
	const locate = (at: { text: string; offset: number; at?: (renderedOffset: number) => number }) =>
		treeRoot
			? tree2.root
			: source !== null
				? findReparsedNodeAtOffset(tree2.root, ctx.readIdentity(source), at, triviaOffsetAdjust, ctx.readIdentity)
				: (findReparsedNodeAtOffset(tree2.root, targetKind, at, triviaOffsetAdjust) ??
					(renderedKind !== targetKind ? findReparsedNodeAtOffset(tree2.root, renderedKind, at, triviaOffsetAdjust) : null));
	const reparsed =
		locate(wrapped) ?? (typeof data === 'function' || recordOf(data) !== undefined ? locate({ text: wrapped.text, offset: pastLeadingExtras(tree2.root, wrapped.offset) }) : null);
	const miscounted = tolerance?.ownSideExtras === undefined ? undefined : ownSideMiscount(tree2.root, wrapped.offset, tolerance.ownSideExtras);
	if (miscounted !== undefined) return { status: 'failed', message: miscounted, rendered };
	if (!reparsed) {
		return {
			status: 'failed',
			message: `kind not found at rendered offset ${wrapped.offset}${/^\s/.test(rendered) ? ' [leading-whitespace render]' : ''}`,
			rendered
		};
	}
	return {
		status: 'round-trip',
		rendered,
		wrapped,
		...(printReparsed ? { reparsedTree: reparsed.toString() } : {}),
		astDiff: source ? astStructuralDiff(source, reparsed, '', ctx.variantChildKinds, tolerance, ctx.readIdentity) : null
	};
}

/** Each visible split kind's placement, from its first occurrence in the corpus. */
function placementsOf(grammar: string, parser: RenderReparseContext['parser'], splitFrom: Readonly<Record<string, string>> | undefined): ReadonlyMap<string, Placement> {
	const splitKinds = new Set(Object.keys(splitFrom ?? {}).filter((kind) => !kind.startsWith('_')));
	const placements = new Map<string, Placement>();
	if (splitKinds.size === 0) return placements;
	for (const entry of loadCorpusEntries(grammar)) {
		const spans = sourceSpans(entry.source);
		const visit = (node: TSNode): void => {
			if (splitKinds.has(node.grammarType) && !placements.has(node.grammarType)) {
				let outer = node.parent;
				while (outer !== null && splitKinds.has(outer.grammarType)) outer = outer.parent;
				if (outer !== null)
					placements.set(node.grammarType, {
						kind: outer.grammarType,
						display: outer.type,
						prefix: spans.slice({ start: outer.startIndex, end: node.startIndex }),
						suffix: spans.slice({ start: node.endIndex, end: outer.endIndex })
					});
			}
			for (const child of node.namedChildren) if (child !== null) visit(child);
		};
		using tree = parser.parse(entry.source);
		visit(tree.root);
		if (placements.size === splitKinds.size) break;
	}
	return placements;
}

export function hostlessReason(renderedKind: string, targetKind: string, ctx: Pick<RenderReparseContext, 'visibleKinds'>): 'no-reparse-wrapper' | 'hidden-kind' {
	return ctx.visibleKinds.has(renderedKind) || ctx.visibleKinds.has(targetKind) ? 'no-reparse-wrapper' : 'hidden-kind';
}

const derivedHosts = new Map<string, Promise<void>>();

function deriveHostsFor(grammar: string, parser: RenderReparseContext['parser']): Promise<void> {
	const cached = derivedHosts.get(grammar);
	if (cached !== undefined) return cached;
	const run = (async () => {
		const declared = await loadReparseHosts(grammar);
		const model = await loadNodeModel(grammar);
		using held = new DisposableStack();
		const corpus: { source: string; root: TSNode }[] = [];
		for (const entry of loadCorpusEntries(grammar)) {
			const { root } = held.use(parser.parse(entry.source));
			if (!root.hasError) corpus.push({ source: entry.source, root });
		}
		const types = await requireGrammarModule(grammar, 'types.ts');
		const idsByName = new Map<string, number[]>();
		for (const table of [types.KIND_NAMES] as ReadonlyMap<number, string>[]) {
			for (const [id, name] of table) idsByName.set(name, [...new Set([...(idsByName.get(name) ?? []), id])]);
		}
		const kindIdsOf = (kind: string): readonly number[] => [...new Set([kind, ...(model.folds.get(kind) ?? [])].flatMap((name) => (idsByName.get(name) ?? []).concat(model.foldedKindIds.get(name) ?? [])))];
		const admits = new Map(Object.entries(model.slotKinds).map(([kind, slots]) => [kind, new Set(Object.values(slots).flat())]));
		for (const [kind, elements] of Object.entries(model.listElementKinds)) admits.set(kind, new Set([...(admits.get(kind) ?? []), ...elements]));
		const identityOfNode = readIdentityOf(model);
		const derived = deriveReparseHosts({
			declared,
			root: model.root,
			kindToSupertypes: buildKindToSupertypes(loadRawEntries(grammar), model.subtypes),
			admits,
			kindIdsOf,
			modelTypeOf: (kind) => model.modelTypes[kind],
			adoptedVariantKinds: await loadVariantAdoptedKinds(grammar),
			corpus,
			parse: (text) => parser.parse(text),
			findAt: (root, source, hosted) => findReparsedNodeAtOffset(root, identityOfNode(source), hosted, 0, identityOfNode),
			same: (source, reparsed) => astStructuralDiff(source, reparsed, '', undefined, undefined, identityOfNode) === null
		});
		setDerivedReparseHosts(grammar, derived);
	})();
	derivedHosts.set(grammar, run);
	return run;
}

/** Load what `renderReparse` needs for `grammar`, rendering through `render`. */

export async function loadRenderReparseContext(
	grammar: string,
	parser: RenderReparseContext['parser'],
	render: RenderReparseContext['render'],
	profile?: RoundtripProfile
): Promise<RenderReparseContext> {
	await loadReparseHosts(grammar);
	await deriveHostsFor(grammar, parser);
	const model = await loadNodeModel(grammar);
	return {
		profile,
		grammar,
		visibleKinds: new Set(loadRawEntries(grammar).filter((entry: { named: boolean }) => entry.named).map((entry: { type: string }) => entry.type)),
		parser,
		render,
		triviaOf: (node) => sidesOf(node),
		kindToSupertypes: buildKindToSupertypes(loadRawEntries(grammar), model.subtypes),
		adoptedVariantKinds: await loadVariantAdoptedKinds(grammar),
		root: model.root,
		variantChildKinds: await loadVariantChildKindsByOwner(grammar),
		readIdentity: readIdentityOf(model),
		accessorOf: await loadSlotAccessorOf(grammar),
		placements: placementsOf(grammar, parser, model.splitFrom),
		folds: model.folds,
		foldedKindIds: model.foldedKindIds
	};
}

export async function validateReadRenderParse(
	grammar: string,
	options: ValidateReadRenderParseOptions = {}
): Promise<ReadRenderParseResult> {
	using parser = treeParser(await loadLanguageForGrammar(grammar));

	const kindNameFromId = await loadKindNameFromId(grammar);
	const accessorOf = await loadSlotAccessorOf(grammar);
	const { backend } = options;
	const nativeEngine = await loadAdoptingEngine(grammar);
	const renderReparseContext = await loadRenderReparseContext(grammar, parser, (node) => nativeEngine.render(node).toString(), options.profile);
	const ownRender = (node: TypedNode): OwnRender => () => renderReparseContext.render(node as AnyUntypedNode);
	const { layout } = (await requireGrammarModule(grammar, 'utils.ts')).triviaFacts;
	const ownSideExtrasOf = (node: TypedNode, sourceOf: (span: { readonly start: number; readonly end: number }) => string): Extra[] => {
		const sides = renderReparseContext.triviaOf(node);
		return [...(sides?.leading ?? []), ...(sides?.trailing ?? [])].flatMap((entry): Extra[] => {
			if (typeof entry === 'number' || layout.has(entry.$type)) return [];
			const span = spanOf(entry);
			return [[kindNameFromId(entry.$type), span == null ? (nodeText(entry) ?? '') : sourceOf(span)]];
		});
	};
	const view = kindViewOf(nativeEngine);
	// The kinds the renderer can handle are those with an emitted body.
	const ruleKinds = deriveRuleKinds(grammar);
	const { delimiterTokens } = await loadNodeModel(grammar);

	const readNode = await readNodeOf(grammar).catch((e: unknown) => new Error(`[validate-read-render-parse] ${(e as Error).message}`));
	if (readNode instanceof Error)
		return { grammar, ...FAILED_RUN, astMatchPass: 0, errors: [{ name: '(wrap-module-load)', message: readNode.message }], astMismatches: [], foldedMismatches: [], skips: [], excluded: [], trivia: [], spellingNormalized: [], flagReordered: [] };
	const canonicalKindNameFromId = await loadStorageKindNameFromId(grammar);
	const { recursive } = options;
	const printsParsedView = recursive !== true && options.onFixture === undefined && validationStorage() === 'arena';
	const entries = loadCorpusEntries(grammar);
	const errors: {
		name: string;
		message: string;
		input?: string;
		rendered?: string;
	}[] = [];
	const astMismatches: ReadRenderParseMismatch[] = [];
	const foldedMismatches: ReadRenderParseMismatch[] = [];
	const skips: ValidatorSkip[] = [];
	const excluded: ValidatorSkip[] = [];
	const trivia: ValidatorSkip[] = [];
	const spellingNormalized: SpellingNormalizedCandidate[] = [];
	const flagReordered: FlagReorderedCandidate[] = [];
	const delimiters = await loadDelimiterSpellings(grammar);
	const flags = await loadFlagTokens(grammar);
	const { admitsOnlyWhitespace } = await loadNodeModel(grammar);
	// A read refused while an entry is walked or a candidate materialized
	// fails that entry: no refusal is a warning.
	let refused: AccessorThrowRecord[] = [];
	const onAccessorThrow = (rec: AccessorThrowRecord): void => {
		refused.push(rec);
	};
	const refusalsOf = (entry: { name: string; source: string }): typeof errors =>
		refused.splice(0).map((rec) => ({
			name: `${entry.name} [${String(rec.type)}]`,
			message: `read: ${rec.key} (${rec.accessor}): ${rec.message}`,
			input: entry.source
		}));
	let pass = 0;
	let astMatchPass = 0;
	let total = 0;
	let shouldStop = false;

	for (const entry of entries) {
		if (shouldStop) break;
		total++;
		refused = [];
		try {
			// Parse original
			using tree1 = parser.parse(entry.source);
		const spans = sourceSpans(entry.source);
			if (tree1.root.hasError) {
				skips.push({ entry: entry.name, reason: 'parse-error', input: entry.source });
				if (process.env.SMTREE_VALIDATOR_ENTRY_LOG) {
					console.log(`ENTRY\t${recursive ? 'deep' : 'shallow'}\t${entry.name}\tskip-parse-error\tast-fail`);
				}
				continue; // Corpus entries with parse errors (intentional error tests)
			}

			// Candidate enumeration by SOURCE kind — the CANONICAL catalog name of
			// the wire `$type` (the grammar symbol the read stamps). Display names
			// are non-injective at alias-source kinds (a true `token_tree` and a
			// `delim_token_tree` occurrence both display "token_tree"), so keying
			// by display would merge kinds that need e.g. disjoint reparse
			// wrappers; display names are resolved per candidate below, only at
			// the WASM `.type` seams. Build the native read handle and walk the
			// WRAPPED tree ONCE.
			const { read, deepRoot } = measureRoundtrip(options.profile, 'read', () => {
				const read = readRoot(nativeEngine, readNode, entry.source, { adoptStyle: true });
				return { read, deepRoot: recursive === true && read.readable ? (read.root(Infinity) as TypedNode) : undefined };
			});
			using _releasesRead = read;
			const candidatesByKind = new Map<
				string,
				{
					start: number;
					end: number;
					node: TypedNode;
					displayKind: string;
				}[]
			>();
			const seen = new Set<string>();
			const visitCandidate = (node: TypedNode): void => {
				const displayKind = kindNameFromId(node.$type);
				const kind = canonicalKindNameFromId(node.$type);
				if (kind === undefined || !ruleKinds.has(kind) || delimiterTokens.has(kind)) return;
				const span = spanOf(node);
				if (span == null) return;
				const { start, end } = span;
				const key = `${kind}@${start}:${end}`;
				if (seen.has(key)) return;
				seen.add(key);
				const list = candidatesByKind.get(kind) ?? [];
				list.push({ start, end, node, displayKind });
				candidatesByKind.set(kind, list);
			};
			if (read.readable) walkWrappedTree(deepRoot ?? (read.root() as TypedNode), accessorOf, visitCandidate, onAccessorThrow);
			const refusals = refusalsOf(entry);
			errors.push(...refusals);
			const testableKinds = [...candidatesByKind.keys()];

			if (testableKinds.length === 0) {
				if (refusals.length > 0) continue;
				skips.push({ entry: entry.name, reason: 'no-testable-kind', input: entry.source });
				if (process.env.SMTREE_VALIDATOR_ENTRY_LOG) {
					console.log(`ENTRY\t${recursive ? 'deep' : 'shallow'}\t${entry.name}\tskip-no-testable\tast-fail`);
				}
				continue;
			}

			// Test round-trip for each testable kind found
			let entryOk = refusals.length === 0;
			let entryAstMatch = entryOk;
			// Tracks whether ANY kind in this entry ever reached a genuine
			// round-trip attempt (kindHadCandidate=true below) — as opposed to
			// every candidate silently `continue`-ing via a neutral skip
			// (no supertype context, empty render). Without this, an entry
			// where EVERY kind's candidates are all neutrally skipped falls
			// through with entryOk/entryAstMatch still at their initial `true`,
			// counting as a pass despite testing nothing at all.
			let entryHadAnyCandidate = !entryOk;
			// A candidate that throws while its input is read, rendered or
			// captured is a failure in its own right: it is reported and fails
			// the entry even when another candidate of its kind round-trips.
			const reportThrown = (failure: (typeof errors)[number]): void => {
				errors.push(failure);
				entryHadAnyCandidate = true;
				entryOk = false;
				entryAstMatch = false;
			};
			for (const kind of testableKinds) {
				if (shouldStop) break;

				let kindOk = false;
				let kindAstMatch = false;
				let kindHadCandidate = false;
				const kindErrors: typeof errors = [];
				const kindAstMismatches: typeof astMismatches = [];

				for (const cand of candidatesByKind.get(kind)!) {
					if (shouldStop) break;
					const inputSource = spans.slice(cand);
					const indices = spans.toIndices(cand);
					const node1ForAst = findSpanNode(tree1.root, indices.start, indices.end, cand.displayKind, canonicalKindNameFromId);
					const tsVisibleKind = node1ForAst?.type;

					const treeRoot = cand.displayKind === tree1.root.type;
					options.profile?.candidate(entry.name, entry.source, kind, cand.start, cand.end);
					let data: AnyUntypedNode | undefined;
					try {
						const at = (cand.node as AnyUntypedNode).$_layout?.at;
						if (printsParsedView) data = cand.node as AnyUntypedNode;
						else if (recursive !== true || options.onFixture !== undefined)
							data = measureRoundtrip(options.profile, 'copy', () =>
								recursive !== true && at !== undefined
									? materializeShallow(cand.node, accessorOf, onAccessorThrow)
									: (materializeDetached(cand.node, accessorOf, onAccessorThrow) as AnyUntypedNode)
							);
					} catch (e) {
						reportThrown({
							name: `${entry.name} [${kind}]`,
							message: `read: ${(e as Error).message}`,
							input: inputSource
						});
						continue;
					}
					const renderedKind = kind;
					const targetKind = tsVisibleKind ?? cand.displayKind;

					// Emit a per-kind progress breadcrumb to stderr when running as
					// an isolation worker (SMTREE_ISOLATE_WORKER=1). MUST use
					// fs.writeSync(2, …) — `process.stderr.write` is BUFFERED for a
					// piped stderr (the child case), so an unflushed breadcrumb is
					// LOST on SIGSEGV and the parent mis-attributes the crash to an
					// earlier kind. writeSync bypasses the stream buffer so the
					// breadcrumb is on the fd before render() can fault.
					if (process.env['SMTREE_ISOLATE_WORKER'] === '1') {
						writeSync(2, `[isolate-progress] ${grammar} ${String(kind)}\n`);
					}
					try {
						const dumpLabel =
							process.env['SMTREE_VALIDATOR_DUMP_RENDER'] && entry.name === process.env['SMTREE_VALIDATOR_DUMP_RENDER']
								? `mode=${recursive ? 'deep' : 'shallow'} entry=${entry.name} kind=${String(kind)}`
								: undefined;
						const reparse = (step: AnyUntypedNode | OwnRender, tolerance: AstTolerance) =>
							renderReparse(step, renderedKind, targetKind, node1ForAst, treeRoot, renderReparseContext, tolerance, dumpLabel, options.onFixture !== undefined);
						const failed = (message: string, rendered: string): void => {
							kindErrors.push({ name: `${entry.name} [${renderedKind}]`, message, input: inputSource, rendered });
							reportFailure(options, {
								grammar,
								backend: backend ?? 'native',
								recursive: recursive === true,
								entryName: entry.name,
								entrySource: entry.source,
								kind,
								renderedKind,
								targetKind,
								range: { start: cand.start, end: cand.end },
								input: inputSource,
								rendered,
								message
							});
							shouldStop = options.stopOnFirstFailure === true;
						};
						const ownSideExtras = ownSideExtrasOf(cand.node, (span) => spans.slice(span));
						const tolerance: AstTolerance = { listSeparators: {}, tolerated: [], delimiters, flags, normalized: [], reordered: [], admitsOnlyWhitespace, ...(data === undefined ? { ownSideExtras } : {}) };
						const outcome = reparse(data ?? (() => nativeEngine.diagnostics.renderTemplates(cand.node as AnyUntypedNode)), tolerance);
						if (outcome.status === 'excluded') {
							excluded.push({ entry: entry.name, kind, reason: outcome.reason, input: inputSource });
							continue;
						}
						if (outcome.status === 'failed') {
							failed(outcome.message, outcome.rendered);
							continue;
						}
						const ownTolerance = ownRenderTolerance(delimiters, ownSideExtras);
						const own = reparse(ownRender(cand.node), ownTolerance);
						if (own.status !== 'round-trip') {
							failed(`own render: ${own.status === 'failed' ? own.message : own.reason}`, own.rendered);
							continue;
						}
						const { rendered, wrapped, reparsedTree } = outcome;

						// Only mark the kind as having had a real candidate attempt
						// when at least one candidate fully round-trips (reparse OK +
						// kind found at offset). This is equivalent to kindHadCandidate
						// iff kindOk — ensuring that entries where ALL candidates produce
						// render artifacts (e.g. broken native Askama output that
						// re-parses with errors) are treated as neutral rather than
						// as genuine failures, matching the pre-refactor baseline where
						// the first-DFS-match strategy would often surface the same
						// broken candidate for every WASM node and never set this flag.
						kindHadCandidate = true;
						kindOk = true;
						// AST comparison: only when we have a WASM source node to
						// compare against (native path without $span skips this).
						const mismatch =
							outcome.astDiff !== null
								? { message: outcome.astDiff, rendered }
								: own.astDiff !== null
									? { message: `own render: ${own.astDiff}`, rendered: own.rendered }
									: undefined;
						if (mismatch !== undefined) {
							kindAstMismatches.push({
								kind: renderedKind,
								entry: entry.name,
								message: mismatch.message,
								input: inputSource,
								rendered: mismatch.rendered,
								start: cand.start,
								end: cand.end
							});
						} else {
							kindAstMatch = true;
							for (const [stepTolerance, stepRendered] of [
								[tolerance, rendered],
								[ownTolerance, own.rendered]
							] as const)
								if (stepTolerance.normalized!.length > 0)
									spellingNormalized.push({ entry: entry.name, kind: renderedKind, input: inputSource, rendered: stepRendered, spellings: stepTolerance.normalized! });
							if (tolerance.reordered!.length > 0)
								flagReordered.push({ entry: entry.name, kind: renderedKind, input: inputSource, rendered, reorders: tolerance.reordered! });
							if (options.onFixture && data !== undefined) {
								// Success path (both re-parse OK + AST match OK) —
								// emit a render fixture (UntypedNode → rendered) and a
								// round-trip fixture (source → reparse s-exp). The
								// data we have matches both shapes; only the shape
								// type tag differs.
								options.onFixture({
									kind: 'render',
									grammar,
									pattern: renderedKind,
									input: selfContainedRenderInput(candidateData(data, renderReparseContext.triviaOf), view),
									expectedOutput: rendered,
									source: entry.source
								});
								options.onFixture({
									kind: 'roundtrip',
									grammar,
									sourceIn: inputSource,
									pattern: renderedKind,
									edits: [],
									expectedSourceOut: rendered,
									expectedReparseTree: reparsedTree!,
									wrappedText: wrapped.text,
									wrappedOffset: wrapped.offset
								});
							}
						}
					} catch (e) {
						const failure = {
							name: `${entry.name} [${renderedKind}]`,
							message: `render: ${(e as Error).message}`,
							input: inputSource
						};
						reportThrown(failure);
						reportFailure(options, {
							grammar,
							backend: backend ?? 'native',
							recursive: recursive === true,
							entryName: entry.name,
							entrySource: entry.source,
							kind,
							renderedKind,
							targetKind,
							range: { start: cand.start, end: cand.end },
							message: failure.message
						});
						shouldStop = options.stopOnFirstFailure === true;
					}
				}

				// Per-kind aggregation: kind passes when ANY candidate
				// node round-tripped; otherwise emit the FIRST per-node
				// failure for the issue list. Strict-AST equality only
				// counts when EVERY candidate node that round-tripped
				// also matched structurally — surfacing partial AST
				// regressions even when entry-pass survives.
				if (process.env.SMTREE_VALIDATOR_KIND_LOG) {
					const outcome = kindHadCandidate ? (kindOk ? 'pass' : 'fail') : kindErrors.length > 0 ? 'fail' : 'neutral';
					console.log(`KIND\t${recursive ? 'deep' : 'shallow'}\t${entry.name}\t${kind}\t${outcome}`);
				}
				if (!kindHadCandidate) {
					// `kindHadCandidate` only flips on a full round-trip SUCCESS,
					// so a kind where every candidate genuinely ATTEMPTED and
					// FAILED (re-parse error / kind not found — the paths that
					// push kindErrors; a thrown candidate is already reported by
					// reportThrown) lands here exactly like a kind
					// whose candidates were all neutrally skipped (no supertype,
					// empty render — paths that push nothing). Distinguish by the
					// collected errors: real failures must be REPORTED and score
					// the entry as a failure — silently `continue`-ing here made
					// 100%-failing kinds invisible to diff-failures entirely (no
					// error line, no fail count), which masked a whole regression
					// class from the standard tooling.
					if (kindErrors.length > 0) {
						errors.push(...kindErrors);
						entryHadAnyCandidate = true;
						entryOk = false;
						entryAstMatch = false;
						continue;
					}
					continue; // every candidate neutrally skipped — neutral on this kind
				}
				entryHadAnyCandidate = true;
				if (!kindOk) {
					errors.push(...kindErrors);
					entryOk = false;
					entryAstMatch = false;
				}
				if (!kindAstMatch) {
					astMismatches.push(...kindAstMismatches);
					entryAstMatch = false;
				} else foldedMismatches.push(...kindAstMismatches);
			}
			for (const failure of refusalsOf(entry)) reportThrown(failure);

			// An entry whose every kind was neutrally skipped (no genuine
			// round-trip attempt ever succeeded past the read step) has tested
			// nothing — score it like the testableKinds.length===0 case above
			// (skip), not a silent pass. See entryHadAnyCandidate's doc comment.
			const namedRoots = tree1.root.namedChildren;
			if (!entryHadAnyCandidate && namedRoots.length > 0 && namedRoots.every((n) => n?.isExtra)) {
				total--;
				trivia.push({ entry: entry.name, reason: 'native-read-dropped-extras', input: entry.source });
			} else if (!entryHadAnyCandidate) {
				skips.push({ entry: entry.name, reason: 'all-candidates-neutral', input: entry.source });
			} else {
				if (entryOk) pass++;
				if (entryAstMatch) astMatchPass++;
			}
			if (process.env.SMTREE_VALIDATOR_ENTRY_LOG) {
				const outcome = !entryHadAnyCandidate ? 'skip' : entryOk ? 'pass' : 'fail';
				const ast = entryHadAnyCandidate && entryAstMatch ? 'ast-pass' : 'ast-fail';
				console.log(`ENTRY\t${recursive ? 'deep' : 'shallow'}\t${entry.name}\t${outcome}\t${ast}`);
			}
		} catch (e) {
			errors.push({
				name: entry.name,
				message: `${(e as Error).message}`,
				input: entry.source
			});
			if (options.stopOnFirstFailure === true) break;
		}
	}

	// Check 7 (anonymous-token override round-trip) removed. It was a
	// legacy check that iterated `overrides.json` anonymous-token fields
	// and verified they survived render→reparse. Overrides now flow
	// through grammar extensions and anonymous tokens are real rule-tree
	// fields already tested by Check 6 (the end-to-end corpus loop).
	// Duplicate work checking a stale invariant.

	emitValidatorMetrics();
	return {
		grammar,
		total,
		pass,
		fail: total - pass - skips.length,
		skip: skips.length,
		astMatchPass,
		errors,
		astMismatches: dedupeMismatchesByContainment(astMismatches),
		foldedMismatches,
		skips,
		excluded,
		trivia,
		spellingNormalized,
		flagReordered
	};
}

function reportFailure(options: ValidateReadRenderParseOptions, failure: ReadRenderParseFailure): void {
	options.onFailure?.(failure);
}

export function formatReadRenderParseReport(result: ReadRenderParseResult): string {
	const lines: string[] = [];
	const icon = result.fail === 0 ? 'v' : 'x';
	lines.push(
		`  ${icon} ${result.pass}/${result.total} read render parse (${result.skip} skipped, ${result.errors.length} errors)`
	);
	lines.push(
		`    ast-match ${result.astMatchPass}/${result.total} (${result.astMismatches.length} structural mismatches)`
	);
	if (result.errors.length > 0) {
		lines.push('');
		lines.push('    Failures:');
		for (const e of result.errors) {
			lines.push(`    x ${e.name}: ${e.message}`);
			if (e.input) lines.push(`      source:   ${JSON.stringify(e.input)}`);
			if (e.rendered) lines.push(`      rendered: ${JSON.stringify(e.rendered)}`);
		}
	}
	if (result.astMismatches.length > 0) {
		lines.push('');
		lines.push('    AST mismatches:');
		for (const e of result.astMismatches.slice(0, 20)) {
			lines.push(`    ~ ${e.entry ? `${e.entry} (${e.kind})` : e.kind}: ${e.message}`);
			if (e.input) lines.push(`      source:   ${JSON.stringify(e.input)}`);
			if (e.rendered) lines.push(`      rendered: ${JSON.stringify(e.rendered)}`);
		}
		if (result.astMismatches.length > 20) {
			lines.push(`    … and ${result.astMismatches.length - 20} more`);
		}
	}
	return lines.join('\n');
}
