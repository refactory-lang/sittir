import type {
	AnyUntypedNode,
	ByteSpan,
	EngineDiagnostics,
	IndentOption,
	LanguageAPI,
	NativeEngineOptions,
	NativeLanguageEngine,
	NativeParseResult,
	ParsedRead,
	ParsedRoot,
	ParseOptions,
	Rendered,
	SlotLayoutWire,
	UnitSidesWire,
	WireNode
} from '@sittir/types';
import { decodeIndex, decodeTree, readObject, type NodeLayoutWire, type ReadIdentity, type TreeHandle, type TriviaSideName } from './read.ts';
import { coordinateOf, holdParsedTree, indexOf, namedReads, nameNativeTrees, rootEdges, toNodeData, type CrossedNode, type KindView, type ReadOutput } from './node-data.ts';
import { mintTreeToken, nativeHandleOf, nativeTreeOf, registerTree, treeOf, treeTokenOf, writableTreeOf, type NativeTree, type TreeToken } from './tree-token.ts';
import type { DescendantBatch, TreeQuery } from './query.ts';
import { ParseErrors } from './parse-errors.ts';
import { cellFormatOf, type CellFormat } from './record-cell.ts';
import { copySideHolds, grantBuilderBytes, readOwnEntries, readOwnUnits, type ArenaChunk, type ArenaRecords, type ParsedChunk, type ParsedRecords, type WritableWords } from './built-arena.ts';
import { mapTriviaEntries, type TriviaSides } from './trivia.ts';
import { arenaRefOf, handleArenaOf, refuseReleasedLeaf } from './built-ref.ts';
import type { LeafHandle } from './handle.ts';
import { bindTree, nodeStorageOf, treeEngineHandle } from './engine-scope.ts';
import { leafWireSides, type NodeAddress } from './utils.ts';
import { routeReadOf } from './record-view.ts';

export const ARENA_FEATURE_REFUSED = 'arena node storage needs an addon built with the `arena` feature';

/** The options object a grammar package types as its `Options`. */
export type RenderOptionValues = Readonly<Record<string, unknown>>;

export interface RenderOptions<O extends object = RenderOptionValues> {
	/** Per-call options, resolved over the engine's own. */
	readonly options?: O;
}

export type RenderSaver = (path: string, create: boolean) => boolean;

export type TextWriter = (path: string, text: string, create: boolean) => boolean;

const savers = new WeakMap<Rendered, RenderSaver>();

export function createRenderHandle(renderText: () => string, save: RenderSaver, writeText: TextWriter, release?: () => void): Rendered {
	let cached: string | undefined;
	let disposed = false;
	function live(): void {
		if (disposed) throw new Error('rendered text disposed');
	}
	function getText(): string {
		live();
		if (cached === undefined) cached = renderText();
		return cached;
	}
	const saver: RenderSaver = (path, create) => {
		live();
		return cached === undefined ? save(path, create) : writeText(path, cached, create);
	};
	const rendered: Rendered = {
		save(path: string): void {
			saver(path, false);
		},
		toString(): string {
			return getText();
		},
		print(): string {
			const text = getText();
			process.stdout.write(text);
			return text;
		},
		[Symbol.dispose](): void {
			if (disposed) return;
			disposed = true;
			cached = undefined;
			release?.();
		}
	};
	savers.set(rendered, saver);
	return rendered;
}

export function saverOf(rendered: Rendered): RenderSaver {
	const saver = savers.get(rendered);
	if (saver === undefined) throw new Error('saverOf: not a render an engine returned');
	return saver;
}

/** The level count a read takes: one by default. */
function depthOf(options: ParseOptions | undefined): number {
	return options?.depth ?? 1;
}

/** How much of a parsed tree's layout it stores apart from its read-time options (`NativeEngineLike.storedLayout`). */
export interface StoredLayout {
	readonly slots: number;
}

/** Whether the records a read of a source leaves answer its nodes as its tree does (`NativeEngineLike.backerParity`). */
export interface BackerParity {
	readonly nodes: number;
	readonly differing: number;
	readonly first?: number;
}

/** The work a tree's layout reads have done so far (`NativeEngineLike.layoutWork`), each count as the addon's `LayoutWork` names it. */
export interface LayoutWork {
	readonly cursorClimbs: number;
	readonly siblingSteps: number;
	readonly rootDescents: number;
	readonly depthNodes: number;
	readonly treeReads: number;
}

export interface NativeEngineLike<TNode = unknown> {
	/** The handle of the engine's state its module's engine functions take. */
	readonly handle: EngineHandle;
	/**
	 * Parse `source` and keep its tree, adopting its style as the engine's options under `options.adoptStyle`.
	 *
	 * @returns JSON `{ treeId, errors }`: the id {@link read} and `disposeTree` take, and the parse's error regions.
	 */
	parse(source: string | object, options?: ParseOptions): string;
	/** A validated native UTF-8 snapshot, consumed by one parse unless an interceptor needs to retain it. */
	readSource?(from: string | Uint8Array, retain: boolean): object;
	/** The full snapshot, only when a parse interceptor requests its source. */
	sourceText?(source: object): string;
	/**
	 * Read the node at descendant `index` of tree `treeId` into its native node, `depth` levels down
	 * (one when absent, `Infinity` for every level); index 0 is the root.
	 *
	 * @throws when the tree is not live, `index` is past its last node, or the grammar's model has no
	 *   route for a child, naming the kind, the child and the index.
	 */
	read(treeId: number, index: number, depth?: number): WireNode<TNode & ReadOutput>;
	/**
	 * A snapshot's layout of the node at descendant `index` of tree `treeId` and of each node under it
	 * that a read gives a layout, as `[row, layout]` pairs in preorder: each layout with its span
	 * (`span`) measured from the start of the native node that holds it and each placed extra and
	 * `ERROR` as its text, the node itself measured from the byte `holderByte`, or, when absent, from
	 * where it or its leading side begins, whichever is first. When an `ERROR` holds the node, the one
	 * pair is that `ERROR`'s.
	 *
	 * @throws as {@link read} does, and when `holderByte` lies after the first byte the snapshot measures.
	 */
	snapshotLayouts(treeId: number, index: number, holderByte?: number | null): readonly (readonly [number, object])[];
	/**
	 * The entries of `side` of the node at descendant `index` of tree `treeId`: the ones a write gave it,
	 * else the ones the tree's trivia table assigns it. An extra is its coordinate, an `ERROR` its kind
	 * and source text, and a run of line layout its whitespace member.
	 *
	 * @throws when the tree is not live, `index` is past its last node, or `side` is none of the three.
	 */
	triviaSide(treeId: number, index: number, side: TriviaSideName): WireNode<ReadOutput>[];
	/**
	 * Replaces `side` of the node at descendant `index` of tree `treeId` with `entries`.
	 *
	 * @throws as {@link triviaSide} does.
	 */
	writeTriviaSide(treeId: number, index: number, side: TriviaSideName, entries: readonly WireNode[]): void;
	/**
	 * The sides of the unit children of the node at descendant `index` of tree `treeId`, which their
	 * slots store as bare kinds: each `{ slot, item, leading?, trailing?, inner? }`, by its slot's
	 * wire key and its item in that slot.
	 *
	 * @throws as {@link triviaSide} does.
	 */
	unitSides(treeId: number, index: number): UnitSidesWire<ReadOutput>[];
	/**
	 * Replaces each side `units` gives of a unit child of the node at descendant `index` of tree
	 * `treeId`, the unit named by its slot's wire key and its item there; the unit sides `units`
	 * does not give stay.
	 *
	 * @throws as {@link writeTriviaSide} does, and for a unit no child of the node is.
	 */
	writeUnitSides(treeId: number, index: number, units: readonly UnitSidesWire[]): void;
	/**
	 * The stored layout of each list slot of the node at descendant `index` of tree `treeId` that
	 * stores any: each `{ slot, before?, after?, separator? }`, by its slot's wire key.
	 *
	 * @throws as {@link triviaSide} does.
	 */
	slotLayouts(treeId: number, index: number): SlotLayoutWire[];
	/**
	 * What {@link triviaSide}, {@link unitSides} and {@link slotLayouts} answer for the node at
	 * descendant `index` of tree `treeId`, in one call: each part and side only when it holds
	 * something.
	 *
	 * @throws as {@link triviaSide} does.
	 */
	nodeLayout(treeId: number, index: number): NodeLayoutWire<ReadOutput>;
	/**
	 * The separator the list at descendant `index` of tree `treeId` writes between its items, as a
	 * grammar id: the one its source spells where its slot stores one, else the one the read-time
	 * options render; `null` for a node that is no list.
	 *
	 * @throws as {@link triviaSide} does.
	 */
	slotSeparator(treeId: number, index: number): number | null;
	/**
	 * The text `span` covers in the source of tree `treeId`: one string of that span's characters, so the source itself never crosses.
	 *
	 * @throws when the tree is not live, or `span` is not a span of its source: past its end, reversed, or splitting a character.
	 */
	text(treeId: number, span: ByteSpan): string;
	/** A new zeroed chunk of `length` words of the engine's built arena, over its native memory, its number, and its meta, where its entries' counts are kept, with the chunk it sealed and that chunk's meta, now sized for its entries. `own`, a chunk one entry takes whole, which seals none and leaves the open one open. Present when the addon carries the record codec. */
	arenaWords?(length: number, own: boolean): { chunk: number; allocation: number; data: WritableWords; meta: Uint8Array; freed: number[]; sealed?: { chunk: number; meta: Uint8Array } };
	/** The chunk of the engine's built arena that builders append their leaves' whole TextRefs to, with at least `least` words of room, over its native memory, its number, and its meta, its count then the words written. Present when the addon carries the record codec. */
	arenaTextRefs?(least: number): { chunk: number; allocation: number; data: WritableWords; meta: Uint8Array; freed: number[] };
	/** `more` counts more of the built entry at `address`, whose count saturated. Present when the addon carries the record codec. */
	arenaBump?(address: number, more: number): void;
	/**
	 * Copies what each pair of `batch` names, a cell and its form (the format's `held.record` or `held.run`), with every record, run
	 * and side record under it, and puts the copy's cell in its source's place. The records of one parsed tree are copied together and
	 * share nothing with it but the source. Four words before the pairs say where to write what builders placed: the words chunk they
	 * append to, its first free word, how many of its blocks are ranked, and 1 for a batch that goes on; the word and the blocks are
	 * moved on past what the call placed. Answers 0 once every copy is whole, else the words the next entry needs: the same batch then goes on in a chunk with
	 * that room, for `longRunWords` or more in one of just that length. The fourth word then answers how many changed records it copied ({@link arenaCopiedChanged}). A cell whose copy is not begun is 0, and each other holds a
	 * count, also when the call refuses. Present when the addon carries the record codec.
	 */
	arenaCopy?(batch: WritableWords): number;
	/** The changed records the last {@link arenaCopy} copied, each one's address and then its copy's. Present when the addon carries the record codec. */
	arenaCopiedChanged?(): number[];
	/** One more count of the built entry at `address`, whose count saturated, told to native before the next engine function runs. Present when the addon carries the record codec. */
	holdSaturated?(address: number): void;
	/** Releases a count of the entry at `address` of form `held`, a builder's or a read's, whose count the caller already dropped to zero when `held` carries the format's `dropped` tag. The releases cross to native in one call before the next engine function runs, at the end of the microtask, or when the engine is disposed, whichever comes first, and a refusal surfaces on that engine function or on dispose. Present when the addon carries the record codec. */
	arenaRelease?(address: number, held: number): void;
	/** Crosses the releases and the holds past a saturated count waiting in JavaScript to native now, as the next engine function would, throwing a refusal one of them met. Present when the addon carries the record codec. */
	crossReleases?(): void;
	crossKeepingFailure?(): void;
	/** Names the function each crossing of releases hands the chunks it freed to. Present when the addon carries the record codec. */
	onFreed?(freed: (chunks: readonly number[]) => void): void;
	/** Parses `source` and keeps no tree, adopting its style as the engine's options under `options.adoptStyle`: as JSON `{ root, source, errors }`, the address of the root's record in the built arena, null when its reader writes none, the address of the source's entry, and its error regions. Present when the addon carries the record codec. */
	parseRecords?(source: string | object, options?: ParseOptions): string;
	/** Chunk `chunk` of the built arena, which a read wrote, over its native memory with no copy, with its meta: `data` for a chunk of its records, `refs` for a TextRef chunk, and the meta alone for a chunk of its sources, whose text crosses through `readEntryText`; null for a chunk no read wrote. Present when the addon carries the record codec. */
	readWords?(chunk: number): ParsedChunk | null;
	/** All of an entry or the UTF-8 byte span [start, end), optionally extended to a character boundary at or before `limit`. */
	readEntryText?(entry: number, start?: number, end?: number, limit?: number): string;
	/** `renderAt` for the node the key `node` names in the read `read`, from the arena alone; with no read, for a node reached from a built owner, the read its record names. Present when the addon carries the record codec. */
	arenaRenderAt?(node: number, leading: boolean, trailing: boolean, options: object | undefined, templates: boolean | undefined, read: ReadIdentity | undefined): string;
	/** `descendants` for a node the read `read` left records of in the built arena: `from` and the batch name nodes as `{ $node, $site? }`, and the batch answers the route from `from` to each. Present when the addon carries the record codec. */
	arenaDescendants?(from: string, kinds: number[] | undefined | null, resume: number[] | undefined | null, limit: number, plan: string | undefined, depth: number | undefined, read: ReadIdentity | undefined): string;
	/** `planHolds` for nodes the read `read` left records of in the built arena, named as `{ $node, $site? }`. Present when the addon carries the record codec. */
	arenaPlanHolds?(addresses: string, plan: string, read: ReadIdentity | undefined): boolean[];
	/** `snapshotLayouts` for the node the key `node` names in the read `read`, `[address of its own side record, allocation identity]`, each pair's node by its key. Present when the addon carries the record codec. */
	arenaSnapshotLayouts?(node: number, holderByte: number | undefined, read: ReadIdentity | undefined): [number, object][];
	/** The bytes in its source of the unit the key `node` names, a site of a record the read `read` left in the built arena. Present when the addon carries the record codec. */
	readUnitSpan?(node: number, read: ReadIdentity | undefined): ByteSpan;
	/** `slotLayouts` for the node the key `node` names in the read `read`. Present when the addon carries the record codec. */
	arenaSlotLayouts?(node: number, read: ReadIdentity | undefined): SlotLayoutWire[];
	/** `slotSeparator` for the node the key `node` names in the read `read`. Present when the addon carries the record codec. */
	arenaSlotSeparator?(node: number, read: ReadIdentity | undefined): number | null;
	/** The bytes the built arena's chunks take, and of them its counts'. Present when the addon carries the record codec. */
	arenaMemory?(): { chunks: number; counts: number; live: number };
	/** Refuses, by name, a runtime that does not allow external array buffers. Present when the addon carries the record codec. */
	externalBuffers?(): void;
	/** Renders the record at `address` of the arena `owner` holds, a built one or, with `read`, the read its route starts at, one that read left. Present when the addon carries the record codec. */
	arenaRender?(owner: object, address: number, leading: boolean, trailing: boolean, options: object | undefined, read: ReadIdentity | undefined): string;
	renderBuiltLeaf?(
		owner: object,
		kind: number,
		text: number,
		sides: TriviaSides<number> | null,
		leading: boolean,
		trailing: boolean,
		options?: object
	): string;
	/** {@link arenaRender}'s text written to `path`, answering whether it wrote. Present when the addon carries the record codec. */
	arenaRenderToFile?(owner: object, address: number, leading: boolean, trailing: boolean, path: string, create: boolean, options: object | undefined, read: ReadIdentity | undefined): boolean;
	/** {@link renderBuiltLeaf}'s text written to `path`, answering whether it wrote. Present when the addon carries the record codec. */
	renderBuiltLeafToFile?(
		owner: object,
		kind: number,
		text: number,
		sides: TriviaSides<number> | null,
		leading: boolean,
		trailing: boolean,
		path: string,
		create: boolean,
		options?: object
	): boolean;
	/**
	 * How much of its layout tree `treeId` stores apart from the options in effect when it was read:
	 * the list slots that store a layout, and the items that store their own separator. A diagnostic.
	 *
	 * @throws when the tree is not live.
	 */
	storedLayout(treeId: number): StoredLayout;
	/**
	 * The work tree `treeId`'s layout reads have done so far: the items its sibling lookups visited, the levels
	 * its lookup cursors climbed and the siblings they stepped across, the moves its trivia placement made down
	 * from its cursor's node, the nodes its depth moves walked, and the times a call was handed its tree. A
	 * diagnostic, so a growth test compares counts, not times.
	 *
	 * @throws when the tree is not live.
	 */
	layoutWork(treeId: number): LayoutWork;
	/**
	 * Parses `source` as a tree and as the records a read of it leaves, then compares each node of the tree with
	 * the node the records answer in its place: the nodes compared, how many differ, and the first that does. The
	 * read's records stay in the engine's arena. A diagnostic. Present when the addon carries the record codec.
	 *
	 * @throws when the engine is in use or disposed, or the read is refused.
	 */
	backerParity?(source: string): BackerParity;
	/**
	 * What the records of the read holding the node keyed `node` store of their layout apart from its read-time
	 * options, as `storedLayout` answers for a tree. A diagnostic. Present when the addon carries the record codec.
	 *
	 * @throws when the engine is disposed, or no read's record holds `node`.
	 */
	arenaStoredLayout?(node: number, read: ReadIdentity | undefined): StoredLayout;
	descendants(
		from: string,
		kinds: number[] | undefined | null,
		resume: number[] | undefined | null,
		limit: number,
		plan?: string | null,
		depth?: number | null
	): string;
	planHolds(addresses: string, plan: string): boolean[];
	/** `node` rendered as text. `reads` names each read `node` names records of, `[address of its own side record, allocation identity, record, ...]`: the render refuses one no longer live, or that did not write a record listed for it. */
	render(node: WireNode, options?: object, reads?: readonly (readonly number[])[]): string;
	/** The node at descendant `index` of tree `treeId` rendered as a render root whose `leading` and `trailing` edges have no neighbour, as {@link render} renders the node a read of it gives; `templates` renders it and every node under it that has a record from its template, each leaf and unit as its source. */
	renderAt(treeId: number, index: number, leading: boolean, trailing: boolean, options?: object, templates?: boolean): string;
	/** {@link render}'s text written to `path`: a new file when `create`, refusing a file at the path, and otherwise a replacement that leaves a file already holding the text untouched. Answers whether it wrote. */
	renderToFile(node: WireNode, path: string, create: boolean, options?: object, reads?: readonly (readonly number[])[]): boolean;
	/** `text` written to `path` as {@link renderToFile} writes a render's text, answering whether it wrote. */
	writeText(path: string, text: string, create: boolean): boolean;
	/** The profile build-native built the binary with; `undefined` for a binary build-native didn't build. */
	readonly buildProfile?: EngineDiagnostics['buildProfile'];
	dispose(): void;
}

/** The handle of a native engine's state (`NativeEngineInstance.handle`) that its module's engine functions take first. */
export type EngineHandle = object;

/** A native `SittirEngine`: its lifecycle and parse, and the handle its module's engine functions take. */
export interface NativeEngineInstance {
	readonly handle: EngineHandle;
	parse: NativeEngineLike['parse'];
	readSource?: NativeEngineLike['readSource'];
	sourceText?: NativeEngineLike['sourceText'];
	dispose(): void;
	readonly buildProfile?: EngineDiagnostics['buildProfile'];
}

const TREE_FUNCTIONS = [
	'read',
	'snapshotLayouts',
	'triviaSide',
	'writeTriviaSide',
	'unitSides',
	'writeUnitSides',
	'slotLayouts',
	'nodeLayout',
	'slotSeparator',
	'text',
	'storedLayout',
	'layoutWork',
	'descendants',
	'planHolds',
	'externalBuffers',
	'writeText'
] as const satisfies readonly (keyof NativeEngineLike)[];

const ENGINE_FUNCTIONS = [
	'backerParity',
	'arenaStoredLayout',
	'render',
	'renderAt',
	'renderToFile',
	'arenaRender',
	'arenaRenderToFile',
	'renderBuiltLeaf',
	'renderBuiltLeafToFile',
	'arenaWords',
	'arenaTextRefs',
	'arenaBump',
	'arenaCopy',
	'arenaCopiedChanged',
	'parseRecords',
	'readWords',
	'readEntryText',
	'arenaRenderAt',
	'arenaDescendants',
	'arenaPlanHolds',
	'arenaSnapshotLayouts',
	'readUnitSpan',
	'arenaSlotLayouts',
	'arenaSlotSeparator',
	'arenaMemory'
] as const satisfies readonly (keyof NativeEngineLike)[];

type TreeFunction = (typeof TREE_FUNCTIONS)[number];
type EngineFunction = (typeof ENGINE_FUNCTIONS)[number];
type OnHandle<F> = F extends (...args: infer A) => infer R ? { call(handle: EngineHandle, ...args: A): R }['call'] : never;

export type NativeModuleLike<TNode = unknown, TEngine extends NativeEngineInstance = NativeEngineInstance> = {
	SittirEngine: new (options?: { options?: object }) => TEngine;
	/** Release one parsed tree of this language. Driven by GC — see `treeDisposalRegistry`. An id that names no tree is ignored. */
	disposeTree(treeId: number): void;
	/** A second tree over the nodes and the source of tree `treeId`, with the sides written to that one so far as its own, by the id it answers, which `disposeTree` takes. */
	copyTree(treeId: number): number;
	/** Trees of this language still held on this thread. Diagnostics only. */
	liveTreeCount(): number;
	/** What this language's live trees hold natively and what their reports have told V8, in bytes. Diagnostics only. */
	treeMemory(): { readonly trees: number; readonly counted: number; readonly reported: number };
	/** The engine image this process mapped: its stamp and the file it was loaded from. Diagnostics only. */
	engineStamp(): { readonly stamp: string; readonly path?: string };
} & Pick<NativeEngineLike<TNode>, TreeFunction> & { readonly [F in EngineFunction]?: OnHandle<NonNullable<NativeEngineLike<TNode>[F]>> } & {
	/** Releases each entry `batch` names, as pairs of its address and its form, the form carrying the format's `dropped` tag for an entry whose count the caller already dropped to zero. Every entry is released and the first refusal is thrown. Answers the chunks freed since JavaScript was last told, null when there are none; a refused batch leaves them to be told next. Present when the addon carries the record codec. */
	readonly arenaRelease?: (handle: EngineHandle, batch: Float64Array) => number[] | null;
	/** The chunk of the built arena's strings that builders append text to, with at least `least` bytes of room, writable over its native memory, its number, and its meta, its cell count then the bytes written. Lent to the engine's arena alone, whose writes are the only ones. Present when the addon carries the record codec. */
	readonly arenaBytes?: (handle: EngineHandle, least: number) => Omit<ArenaChunk<Uint8Array>, 'sealed'>;
};

const builderBytes = new WeakMap<object, (least: number) => ArenaChunk<Uint8Array>>();
const releaseRoom = new WeakMap<object, (releases: number) => void>();

/**
 * A new engine of `native`, as {@link NativeEngineLike}: its module's tree functions as they are, and its engine
 * functions bound to the engine's handle.
 */
export function nativeEngineOf<TNode, TEngine extends NativeEngineInstance>(native: NativeModuleLike<TNode, TEngine>, options?: { options?: object }): NativeEngineLike<TNode> {
	const instance = new native.SittirEngine(options);
	const { handle } = instance;
	const { arenaBump, arenaRelease, arenaBytes } = native;
	const heldPast = new Map<number, number>();
	let releases = new Float64Array(256);
	let released = 0;
	let crossing = false;
	let refused: { readonly error: unknown } | undefined;
	let onFreed: ((chunks: readonly number[]) => void) | undefined;
	const cross = (): void => {
		for (const [address, more] of heldPast) {
			heldPast.delete(address);
			arenaBump!(handle, address, more);
		}
		if (released === 0) return;
		const batch = releases.subarray(0, released);
		released = 0;
		const freed = arenaRelease!(handle, batch);
		if (freed !== null) onFreed?.(freed);
	};
	const crossKeepingFailure = (): void => {
		try {
			cross();
		} catch (error) {
			refused ??= { error };
		}
	};
	const crossAtTheEnd = (): void => {
		crossing = false;
		crossKeepingFailure();
	};
	const settled = (): void => {
		if (heldPast.size !== 0 || released !== 0) cross();
		if (refused === undefined) return;
		const { error } = refused;
		refused = undefined;
		throw error;
	};
	const release = (address: number, held: number): void => {
		if (released + 2 > releases.length) {
			const grown = new Float64Array(releases.length * 2);
			grown.set(releases);
			releases = grown;
		}
		releases[released] = address;
		releases[released + 1] = held;
		released += 2;
		if (crossing) return;
		crossing = true;
		queueMicrotask(crossAtTheEnd);
	};
	const reserve = (count: number): void => {
		const needed = released + 2 * count;
		if (needed <= releases.length) return;
		let length = releases.length;
		while (length < needed) length *= 2;
		const grown = new Float64Array(length);
		grown.set(releases.subarray(0, released));
		releases = grown;
	};
	const engine: Record<string, unknown> = {
		handle,
		buildProfile: instance.buildProfile,
		readSource: instance.readSource?.bind(instance),
		sourceText: instance.sourceText?.bind(instance),
		parse: (source: string | object, options?: ParseOptions) => {
			settled();
			return instance.parse(source, options);
		},
		dispose: () => {
			try {
				if (released !== 0 || refused !== undefined) settled();
			} finally {
				heldPast.clear();
				released = 0;
				refused = undefined;
				instance.dispose();
			}
		},
		holdSaturated: arenaBump && ((address: number) => void heldPast.set(address, (heldPast.get(address) ?? 0) + 1)),
		arenaRelease: arenaRelease && release,
		crossReleases: arenaRelease && settled,
		crossKeepingFailure: arenaRelease && crossKeepingFailure,
		onFreed:
			arenaRelease &&
			((freed: (chunks: readonly number[]) => void) => {
				onFreed = freed;
			})
	};
	for (const name of TREE_FUNCTIONS) engine[name] = native[name];
	for (const name of ENGINE_FUNCTIONS) {
		const call = native[name] as ((...args: unknown[]) => unknown) | undefined;
		engine[name] =
			call &&
			((...args: unknown[]) => {
				settled();
				return call(handle, ...args);
			});
	}
	if (arenaRelease !== undefined) releaseRoom.set(engine, reserve);
	if (arenaBytes !== undefined)
		builderBytes.set(engine, (least) => {
			settled();
			return arenaBytes(handle, least);
		});
	return engine as unknown as NativeEngineLike<TNode>;
}

export type NativeBackendStatusLike<TModule extends NativeModuleLike = NativeModuleLike> = {
	readonly name: 'native';
	readonly native: TModule;
	readonly hashMatch?: true;
};

export type JsBackendStatusLike = {
	readonly name: 'js';
	readonly reason?: string;
	readonly hashMatch?: false;
};

export type BackendStatusLike<TModule extends NativeModuleLike = NativeModuleLike> =
	| NativeBackendStatusLike<TModule>
	| JsBackendStatusLike;

export interface GrammarEngineConfig<
	TNode = unknown,
	TModule extends NativeModuleLike<TNode> = NativeModuleLike<TNode>
> {
	templatesPath: string;
	kindNames: ReadonlyMap<number, string>;
	rebuildWrappers: ReadonlySet<number>;
	getActiveBackend: () => BackendStatusLike<TModule>;
}

export type { ParseOptions };

/**
 * Raw reader access — the un-wrapped node data behind the product API.
 * `parse()` on a grammar engine returns a wrapped root; this surface hands
 * back the reader's own output (data plus the owning tree handle) for
 * probes, validators, and anything that inspects the wire shape itself.
 */
/**
 * Engine internals, reached through the `diagnostics` property rather than
 * the engine's own surface because they are NOT public API. These return raw
 * node DATA with reader stubs for children; the public entry point is
 * `ParseEngine.parse`, which wraps what these produce. Reach for these only
 * from inside the wrap layer or from validator/diagnostic tooling.
 */
export interface NativeEngineDiagnostics<TRoot extends AnyUntypedNode = AnyUntypedNode>
	extends EngineDiagnostics<TRoot & ParsedRoot, TreeHandle> {}

/**
 * The render half of the public surface: turning node DATA back into source,
 * and the lifecycle that owns the native handle. Deliberately separate from
 * `ParseEngine` so a consumer that only renders can say so in its types —
 * notably each grammar's `boundary.ts`, which node construction reaches
 * through `utils.ts`. Depending on the narrower contract there is what keeps
 * rendering from dragging in the parse surface, and the module graph acyclic.
 */
export interface RenderEngine<O extends object = RenderOptionValues, IndentChar extends string = never> {
	render<const I extends string = string>(node: AnyUntypedNode | number, options?: RenderOptions<O & IndentOption<I, IndentChar>>): Rendered;
	/**
	 * Releases `node`, as its `[Symbol.dispose]` does: the record of a node this engine's builders returned and has not
	 * been placed since, and with it each record only it held. Any other node is left as it is.
	 *
	 * @param node - A node this engine built, read, or neither.
	 * @throws For a node another engine built.
	 */
	release(node: object): void;
	dispose(): void;
}

/**
 * The parse half of the public surface: source in, a WRAPPED tree out.
 * `TTree` is the grammar's own root surface, so this is implemented per
 * grammar rather than by the shared native binding — the wrapping is what
 * makes it public, and what makes it need `wrap.ts`.
 */
export interface ParseEngine<TTree> {
	parse(source: string | Uint8Array, options?: ParseOptions): TTree;
}

/**
 * The shared engine the native binding supplies: rendering, plus the
 * internals under `diagnostics`. A grammar's own engine composes this with
 * `ParseEngine<TTree>` to add the public `parse`.
 */
export interface SittirEngine<
	TRoot extends AnyUntypedNode = AnyUntypedNode,
	O extends object = RenderOptionValues,
	IndentChar extends string = never
> extends RenderEngine<O, IndentChar> {
	readonly diagnostics: NativeEngineDiagnostics<TRoot>;
	readonly builtRecords?: ArenaRecords;
	readonly readSource?: NativeLanguageEngine<LanguageAPI>['readSource'];
	writeText(path: string, text: string, create: boolean): boolean;
}

export type { ParsedRoot };

export type ParseAndReadResult<TRoot extends AnyUntypedNode = AnyUntypedNode> = ParsedRead<TRoot & ParsedRoot, TreeHandle>;

/**
 * Frees a native tree once JavaScript can no longer read from it.
 *
 * Reads are lazy, so a tree has to outlive the call that parsed it: every
 * unhydrated child holds a handle the native side must still be able to
 * answer. Nothing on the JS side knows when the last of those handles is
 * gone — but the garbage collector does. Each tree gets a token that its
 * `read` closure captures and that every parsed object a read returns holds
 * (`holdTree`), so the token stays reachable exactly as long as the tree
 * handle or any object naming the tree; when the token is collected, the
 * tree is dropped.
 *
 * No engine is held, weakly or strongly. The live trees of a language belong
 * to its addon, so the entry carries the addon's release function: a tree is
 * released whether the engine that parsed it is alive, disposed or collected.
 */
const treeDisposalRegistry = new FinalizationRegistry<{
	readonly release: (treeId: number) => void;
	readonly treeId: number;
}>(({ release, treeId }) => release(treeId));

/**
 * Tagged-union result for `createNativeEngine` — mirrors the
 * `loadNativeEngineForGrammar` pattern in
 * `packages/tools/src/validate/common.ts`: `engine: null` always carries a
 * `reason` string (the real failure cause) instead of discarding it.
 */
export type CreateNativeEngineResult<
	TRoot extends AnyUntypedNode = AnyUntypedNode,
	O extends object = RenderOptionValues,
	IndentChar extends string = never
> =
	| { readonly engine: SittirEngine<TRoot, O, IndentChar>; readonly reason?: undefined }
	| { readonly engine: null; readonly reason: string };

function parseResult<T extends NativeParseResult | ParsedRecords>(
	json: string,
	options: ParseOptions | undefined,
	discard: (parsed: T) => void
): T {
	const parsed = JSON.parse(json) as T;
	if (options?.errors === 'throw' && parsed.errors.length > 0) {
		discard(parsed);
		throw new ParseErrors(Object.freeze(parsed.errors));
	}
	return parsed;
}

export function createNativeEngine<
	TRoot extends AnyUntypedNode = AnyUntypedNode,
	O extends object = RenderOptionValues,
	IndentChar extends string = never,
	TNode = unknown,
	TModule extends NativeModuleLike<TNode> = NativeModuleLike<TNode>
>(
	config: GrammarEngineConfig<TNode, TModule>,
	options?: NativeEngineOptions<O & IndentOption<string, IndentChar>>
): CreateNativeEngineResult<TRoot, O, IndentChar> {
	const status = config.getActiveBackend();
	if (status.name !== 'native') {
		return { engine: null, reason: status.reason ?? `active backend is '${status.name}', not 'native'` };
	}

	const nodeStorage = nodeStorageOf(options);

	try {
		const cellFormat = nodeStorage === 'arena' ? cellFormatOf(status.native) : undefined;
		if (nodeStorage === 'arena' && cellFormat === undefined) throw new Error(ARENA_FEATURE_REFUSED);
		const engine = nativeEngineOf(status.native, options?.options === undefined ? undefined : { options: options.options });
		if (nodeStorage === 'arena') {
			if (engine.externalBuffers === undefined) throw new Error(ARENA_FEATURE_REFUSED);
			engine.externalBuffers();
		}
		const kindView: KindView = {
			isWrapper: (kindId) => config.rebuildWrappers.has(kindId)
		};

		const discardTree = (parsed: NativeParseResult) => status.native.disposeTree(parsed.treeId);
		const nativeTree = (id: number): NativeTree => {
			const native = { id, tokens: 1 };
			treeDisposalRegistry.register(native, { release: status.native.disposeTree, treeId: id });
			return native;
		};
		const copiedTree = (shared: NativeTree): NativeTree => copySideHolds(shared, nativeTree(status.native.copyTree(shared.id)));
		const treeOn = (token: TreeToken, parsed: NativeTree, errors: TreeHandle['errors']): TreeHandle => {
			const sides = (): number => nativeTreeOf(token).id;
			const written = (): number => writableTreeOf(token, copiedTree);
			const readObjectAt = (index: number, depth: number): WireNode<ReadOutput> => {
				const node = engine.read(parsed.id, index, depth);
				if (typeof node === 'object') holdParsedTree(node, token);
				return node;
			};
			const roots = new Map<number, unknown>();
			const tree: TreeHandle = {
				id: parsed.id,
				token,
				text: (span) => engine.text(parsed.id, span),
				read: (index, depth = 1) => {
					if (index !== 0) return readObjectAt(index, depth);
					let cached = roots.get(depth);
					if (cached === undefined) {
						cached = Object.assign(readObject(readObjectAt(0, depth), 'the root'), { $errors: errors });
						roots.set(depth, cached);
					}
					return cached;
				},
				errors,
				snapshotLayouts: (index, _read, holderByte) => engine.snapshotLayouts(sides(), index, holderByte),
				triviaSide: (index, side) => readOwnEntries(tree, engine.triviaSide(sides(), index, side), token),
				writeTriviaSide: (index, _read, side, entries) => engine.writeTriviaSide(written(), index, side, entries),
				unitSides: (index) => readOwnUnits(tree, engine.unitSides(sides(), index), token),
				writeUnitSides: (index, _read, units) => engine.writeUnitSides(written(), index, units),
				slotLayouts: (index) => engine.slotLayouts(parsed.id, index),
				nodeLayout: (index) => {
					const { trivia, units, ...layout } = engine.nodeLayout(sides(), index);
					return {
						...layout,
						...(trivia !== undefined && { trivia: mapTriviaEntries(trivia, (entries) => readOwnEntries(tree, entries, token)) }),
						...(units !== undefined && { units: readOwnUnits(tree, units, token) })
					};
				},
				slotSeparator: (index) => engine.slotSeparator(parsed.id, index) ?? undefined,
				query: queryOver(engine.descendants, engine.planHolds),
				copied: (copy) => {
					const other = treeOn(copy, parsed, errors);
					const handle = treeEngineHandle(tree);
					if (handle !== undefined) bindTree(other, handle);
					return other;
				}
			};
			return tree;
		};
		const parseTree = (source: string | object, parseOptions?: ParseOptions): TreeHandle => {
			const { treeId, errors } = parseResult(engine.parse(source, parseOptions), parseOptions, discardTree);
			const native = nativeTree(treeId);
			const token = mintTreeToken(treeId, native);
			const tree = treeOn(token, native, Object.freeze(errors));
			registerTree(token, tree);
			return tree;
		};

		const parseAndRead = (source: string | object, parseOptions?: ParseOptions) => {
			const tree = parseTree(source, parseOptions);
			return { tree, root: tree.read!(0, depthOf(parseOptions)) as TRoot & ParsedRoot };
		};
		const writeText: TextWriter = (path, text, create) => engine.writeText(path, text, create);

		function readRendered(node: object, options: object | undefined, templates: boolean): string {
			const { arenaRenderAt } = engine;
			if (arenaRenderAt === undefined) throw new Error(ARENA_FEATURE_REFUSED);
			const changed = rootEdges(node);
			return arenaRenderAt.call(engine, indexOf(node)!, changed.leading, changed.trailing, options, templates, routeReadOf(node));
		}

		function renderTemplates(node: AnyUntypedNode): string {
			const at = coordinateOf(node);
			if (at === undefined) throw new Error('renderTemplates renders a node as a read gave it, and this one was built or edited');
			const changed = rootEdges(node);
			if ('$node' in at) return readRendered(node, undefined, true);
			const named = nativeHandleOf(treeTokenOf(node), at.$treeHandle);
			return engine.renderAt(decodeTree(named), decodeIndex(named), changed.leading, changed.trailing, undefined, true);
		}

		function renderNativeNode(node: AnyUntypedNode | number, opts?: RenderOptions<O>): Rendered {
			const perCall = opts?.options;
			const holdsTrees = (): unknown => node;
			const built = typeof node === 'number' ? undefined : arenaRefOf(node);
			if (built !== undefined) {
				const changed = rootEdges(node as object);
				const { arenaRender, renderBuiltLeaf, arenaRenderToFile, renderBuiltLeafToFile } = engine;
				if (arenaRender === undefined || renderBuiltLeaf === undefined || arenaRenderToFile === undefined || renderBuiltLeafToFile === undefined)
					throw new Error(ARENA_FEATURE_REFUSED);
				const at = built.at;
				if (at !== undefined) {
					const live = (): number => {
						const record = built.arena.liveAt(node as object);
						if (!built.arena.parsed(record)) built.arena.writeReplacements();
						return record;
					};
					const text = (): string => arenaRender.call(engine, built.arena.owner, live(), changed.leading, changed.trailing, perCall, built.arena.readOfView(node as object));
					return createRenderHandle(
						text,
						(path, create) => arenaRenderToFile.call(engine, built.arena.owner, live(), changed.leading, changed.trailing, path, create, perCall, built.arena.readOfView(node as object)),
						writeText
					);
				}
				const kind = (node as AnyUntypedNode).$type as number;
				const withText = <T>(use: (textRef: number) => T): T => {
					refuseReleasedLeaf(node as unknown as LeafHandle, built.arena);
					built.arena.writeReplacements();
					return built.arena.withLeafTextRef(kind, built.text, use);
				};
				return createRenderHandle(
					() => built.arena.withKeptSides(leafWireSides(node as object), (sides) => withText((text) => renderBuiltLeaf.call(engine, built.arena.owner, kind, text, sides, changed.leading, changed.trailing, perCall))),
					(path, create) => built.arena.withKeptSides(leafWireSides(node as object), (sides) => withText((text) => renderBuiltLeafToFile.call(engine, built.arena.owner, kind, text, sides, changed.leading, changed.trailing, path, create, perCall))),
					writeText
				);
			}
			const named = typeof node === 'number' ? undefined : coordinateOf(node);
			if (named !== undefined && '$node' in named) {
				const text = (): string => readRendered(node as object, perCall, false);
				return createRenderHandle(text, (path, create) => writeText(path, text(), create), writeText);
			}
			const nodes: object[] = [];
			const crossed: CrossedNode[] = [];
			const data = typeof node === 'number' ? node : toNodeData(node, kindView, engine.handle, nodes, crossed);
			const current = (): typeof data => {
				holdsTrees();
				nameNativeTrees(crossed);
				return data;
			};
			const reads = (): (readonly number[])[] | undefined => namedReads(nodes);
			return createRenderHandle(
				() => engine.render(current(), perCall, reads()),
				(path, create) => engine.renderToFile(current(), path, create, perCall, reads()),
				writeText
			);
		}

		return {
			engine: {
				builtRecords: cellFormat === undefined ? undefined : arenaRecordsOf(engine, cellFormat, kindView),
				render(node, opts) {
					return renderNativeNode(node, opts);
				},

				writeText,
				readSource(from, retain) {
					const { readSource, sourceText } = engine;
					if (!readSource || !sourceText) throw new Error('reading a file or bytes needs an addon built with native file input');
					const handle = readSource(from, retain);
					return {
						handle,
						text: () => sourceText(handle),
						parseAndRead: (options) => parseAndRead(handle, options)
					};
				},

				release(node) {
					const read = treeOf(node)?.arena;
					const arena = handleArenaOf(node) ?? (read?.holdsRootWithoutView(node) ? read : undefined);
					arena?.releaseHandle(node);
				},

				dispose() {
					engine.dispose();
				},

				diagnostics: {
					buildProfile: engine.buildProfile,
					arenaMemory: () => (cellFormat === undefined ? undefined : engine.arenaMemory?.()),
					renderTemplates,
					parseTree,
					parseAndRead
				}
			}
		};
	} catch (e) {
		return { engine: null, reason: e instanceof Error ? e.message : String(e) };
	}
}

function queryOver(descendants: NonNullable<NativeEngineLike['arenaDescendants']>, planHolds: NonNullable<NativeEngineLike['arenaPlanHolds']>): TreeQuery {
	return {
		descendants: (walk, read) => {
			const batch = JSON.parse(
				descendants(
					JSON.stringify(walk.from),
					walk.kinds === undefined ? undefined : [...walk.kinds],
					walk.resume === undefined ? undefined : [...walk.resume],
					walk.limit,
					walk.plan === undefined ? undefined : JSON.stringify(walk.plan),
					walk.depth,
					read
				)
			) as Omit<DescendantBatch, 'origin'> & { readonly origin: number | NodeAddress };
			return { ...batch, origin: typeof batch.origin === 'number' ? { handle: batch.origin } : batch.origin };
		},
		planHolds: (addresses, plan, read) => planHolds(JSON.stringify(addresses), JSON.stringify(plan), read)
	};
}

const nativeRecords = new WeakMap<object, ArenaRecords>();

export function nativeArenaRecords(native: object): ArenaRecords | undefined {
	return nativeRecords.get(native);
}

function arenaRecordsOf(engine: NativeEngineLike, format: CellFormat, kinds: KindView): ArenaRecords {
	const { arenaWords, arenaTextRefs, arenaCopy, arenaCopiedChanged, holdSaturated, arenaRelease, crossReleases, crossKeepingFailure, onFreed, parseRecords, readWords, readEntryText, arenaDescendants, arenaPlanHolds, arenaSnapshotLayouts, readUnitSpan, arenaSlotLayouts, arenaSlotSeparator } = engine;
	const arenaBytes = builderBytes.get(engine);
	const reserve = releaseRoom.get(engine);
	if (
		holdSaturated === undefined ||
		arenaRelease === undefined ||
		reserve === undefined ||
		crossReleases === undefined ||
		crossKeepingFailure === undefined ||
		onFreed === undefined ||
		arenaWords === undefined ||
		arenaBytes === undefined ||
		arenaTextRefs === undefined ||
		arenaCopy === undefined ||
		arenaCopiedChanged === undefined ||
		parseRecords === undefined ||
		readWords === undefined ||
		readEntryText === undefined ||
		arenaDescendants === undefined ||
		arenaPlanHolds === undefined ||
		arenaSnapshotLayouts === undefined ||
		readUnitSpan === undefined ||
		arenaSlotLayouts === undefined ||
		arenaSlotSeparator === undefined
	)
		throw new Error(ARENA_FEATURE_REFUSED);
	const discardRead = ({ root }: ParsedRecords) => {
		if (root === null) return;
		arenaRelease.call(engine, root, format.held.record);
		crossReleases.call(engine);
	};
	return grantBuilderBytes(
		{
			format,
			owner: engine.handle,
			kinds,
			words: (length, own) => arenaWords.call(engine, length, own),
			textRefs: (least) => arenaTextRefs.call(engine, least),
			copy: (batch) => arenaCopy.call(engine, batch),
			copiedChanged: () => arenaCopiedChanged.call(engine),
			bump: (at) => holdSaturated.call(engine, at),
			release: (at, held) => arenaRelease.call(engine, at, held),
			reserve,
			cross: () => crossReleases.call(engine),
			crossKeepingFailure: () => crossKeepingFailure.call(engine),
			onFreed: (freed) => onFreed.call(engine, freed),
			read: (chunk) => readWords.call(engine, chunk) ?? undefined,
			entryText: readEntryText.bind(engine),
			parse: (source, options) => parseResult(parseRecords.call(engine, source, options), options, discardRead),
			query: queryOver(arenaDescendants.bind(engine), arenaPlanHolds.bind(engine)),
			unitSpan: (node, read) => readUnitSpan.call(engine, node, read),
			snapshotLayouts: (node, read, holderByte) => arenaSnapshotLayouts.call(engine, node, holderByte, read),
			slotLayouts: (node, read) => arenaSlotLayouts.call(engine, node, read),
			slotSeparator: (node, read) => arenaSlotSeparator.call(engine, node, read) ?? undefined
		},
		arenaBytes
	);
}

export function nativeLanguageEngine<API extends LanguageAPI, IndentChar extends string = never>(
	engine: SittirEngine<AnyUntypedNode, API['options'], IndentChar>
): NativeLanguageEngine<API> {
	const language: NativeLanguageEngine<API> = {
		render(node, options) {
			return options === undefined || Object.keys(options).length === 0 ? engine.render(node) : engine.render(node, { options });
		},
		parseTree(source, options) {
			return engine.diagnostics.parseTree(source, options);
		},
		parseAndRead(source, options) {
			return engine.diagnostics.parseAndRead(source, options);
		},
		readSource: engine.readSource,
		buildProfile: engine.diagnostics.buildProfile,
		arenaMemory: engine.diagnostics.arenaMemory,
		renderTemplates(node) {
			return engine.diagnostics.renderTemplates(node);
		},
		writeText(path, text, create) {
			return engine.writeText(path, text, create);
		},
		release(node) {
			engine.release(node);
		},
		dispose() {
			engine.dispose();
		}
	};
	if (engine.builtRecords !== undefined) nativeRecords.set(language, engine.builtRecords);
	return language;
}
