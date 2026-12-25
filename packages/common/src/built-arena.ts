import type {
	ByteSpan,
	CommitScope,
	EngineIdentity,
	ErrorRegion,
	NodeCoordinate,
	ParseOptions,
	UnitSidesWire,
	WireNode
} from '@sittir/types';
import { bindTree, engineOf, isLive, sameLanguage, treeArena, type TreeEngineHandle } from './engine-scope.ts';
import { asReadOutput, coordinateIndex, coordinateOf, forEachReadObject, holdParsedCoordinate, holdParsedTree, isParsed, type KindView, keyName, nodeKey, type ReadOutput, refuseReleasedCoordinate, type SourceIdentity, isUnitItem, standFor, unitPlaces } from './node-data.ts';
import { decodeTree, flanksBeside, isCoordinate } from './read.ts';
import { mintTreeToken, nameInTree, nativeTreeOf, registerTree, treeOf, treeTokenOf, type NativeTree, type TreeToken } from './tree-token.ts';
import type { ChunkWords, ReadIdentity, TreeHandle, TriviaSideName } from './read.ts';
import type { NamedLeaf, TreeQuery } from './query.ts';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { checkedKindId } from './kind-id.ts';
import { addressOf, builtSideWords, chunkOf, decodeBuiltSide, decodeCell, decodeListCell, decodeSideAtSite, unpackedSite, decodeSideRead, decodeSideRows, decodeSideSides, decodeSideSpan, headerGapCodes, headerGapKinds, headerKind, headerSideBits, leafItemPastNames, packedSite, sideRowsHead, sideSiteRow, sideUnderRows, siteIndexIn, siteKey, type BuiltSide, type SideRowsHead, siteOfKey, withKind, wordMaskOf, wordOf, type CellFormat, type CellSite, type SideRows, type SideSpan, type RecordCell } from './record-cell.ts';
import { decodeTextRef, textRefWords, type TextRefFields } from './text-ref.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { byteIndexTable, indexAt, type ByteIndexTable } from './span.ts';
import { builtLeafOf, arenaRefOf, handleArenaOf, liveRecordAt, packSite, refuseReleasedLeaf, siteOf, type ArenaRecordRef } from './built-ref.ts';
import { leafLiteral, type LeafLiteral } from './leaf-literal.ts';
import { cacheOf, freedRecord, linkUnder, parsedLeaf, parsedPosition } from './record-view.ts';
import { memberIn } from './spelled.ts';
import { CALLBACK_IN_BUILD, HANDLE, heldRootOf, isBeingUpdated, isExpired, isInCallback, isLeafHandle, isLeafLiteral, isRecordPosition, LEAF_TEXT, LINK, NO_READ_ROUTES, NO_STEP, noteChange, OTHER_READ, OWN_LINK, ownStartOf, PLACED_WHILE_UPDATED, refuseExpiredLink, RELEASE_COUNT, resolveRoot, SCOPE_IN_BUILD, takeMembers, UPDATE_IN_BUILD, type LeafHandle, type LeafMaker, type LeafSite, type Link, type NoReadRoute, type RecordHandle, type RecordPosition, type RouteRoot, type RouteStep, type Routed, type RoutedCoordinate, type TreeOwner } from './handle.ts';
import { keepExemplar } from './exemplars.ts';
import { forEachTriviaList, keepsSource, mapTriviaEntries, standsForReplaced, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { Source } from './source.ts';
import { sourceOf } from './source-stamp.ts';

/** A built leaf's text as its arena holds it: the packed address of its whole TextRef, 0 before its leaf is first placed, its text, and the words of the TextRef chunk it lies in. */
export interface BuiltText {
	readonly at: number;
	readonly text: string;
	readonly data?: ChunkWords;
}

/** A TextRef the arena knows: its kind, the pool entry it names, and its built text. */
interface KnownText {
	readonly kind: number;
	readonly entry: number;
	readonly built: BuiltText;
}

export type WritableWords = Uint32Array;

export interface BuiltWords {
	readonly data: WritableWords;
	readonly base: number;
	readonly words: number;
}

export interface BuiltPlace extends BuiltWords {
	readonly at: number;
}

export interface BuiltDraft extends BuiltPlace {
	readonly copyOf: number | undefined;
	readonly kept: Readonly<Record<number, unknown>> | undefined;
	patched: number[] | undefined;
	placedSides: { readonly key: number; readonly cells: readonly number[] }[] | undefined;
	start: RouteRoot | undefined;
	holds: boolean;
	keeps: boolean;
	claim: Claim | undefined;
	origins: Map<number, number> | undefined;
}

type Wrap = (data: object, tree: TreeHandle) => unknown;

export interface ArenaChunks {
	readonly words: readonly WritableWords[];
}

export interface ArenaChunk<A extends WritableWords | Uint8Array> {
	readonly chunk: number;
	readonly allocation: number;
	readonly data: A;
	readonly meta: Uint8Array;
	readonly freed: readonly number[];
	readonly sealed?: { readonly chunk: number; readonly meta: Uint8Array };
}

export interface ArenaRecords extends Required<Pick<TreeHandle, 'snapshotLayouts' | 'slotLayouts' | 'slotSeparator' | 'isEmpty'>> {
	readonly format: CellFormat;
	readonly owner: object;
	readonly kinds: KindView;
	words(length: number, own: boolean): ArenaChunk<WritableWords>;
	textRefs(least: number): ArenaChunk<WritableWords>;
	bump(at: number): void;
	copy(batch: WritableWords): number;
	release(at: number, held: number): void;
	cross(): void;
	crossKeepingFailure(): void;
	onFreed(freed: (chunks: readonly number[]) => void): void;
	read(chunk: number): ParsedChunk | undefined;
	entryText(entry: number, start?: number, end?: number, limit?: number): string;
	parse(source: string | object, options?: ParseOptions): ParsedRecords;
	unitSpan(key: number, read: ReadIdentity | undefined): ByteSpan;
	readonly query: TreeQuery;
}

interface CountAt {
	readonly counts: Uint8Array;
	readonly index: number;
}

export type ParsedChunk = ({ readonly data: WritableWords; readonly meta: Uint8Array } | TextRefChunk | { readonly meta: Uint8Array }) & { readonly allocation: number };

export interface TextRefChunk {
	readonly refs: Uint32Array;
	readonly meta: Uint8Array;
}

function holdsTextRefs(read: ParsedChunk): read is ParsedChunk & TextRefChunk {
	return 'refs' in read;
}

export interface ParsedRecords {
	readonly root: number | null;
	readonly source: number;
	readonly length: number;
	readonly read: number;
	readonly allocation: number;
	readonly errors: readonly ErrorRegion[];
}

const STRINGS_WRITTEN_WORD = 1;
const COPIED_AT = 4;
const SHORTEST_SLICED_STRING = process.versions.bun === undefined ? 13 : 2;
const SPACE = 0x20;
const EXACT_SPAN_READS = 3;
const READ_AHEAD_BYTES = 4096;

interface Claim {
	readonly node: RecordHandle;
	readonly place: RouteRoot;
	made: object | undefined;
}

interface OwnSide {
	readonly header: number;
	readonly side: number;
}

interface CommitMark {
	readonly unread: RouteRoot;
	readonly minted: number;
	readonly kept: Set<unknown>;
	closed: boolean;
}
const releasedRecord = (at: number): string => `the node at ${at} was released: its record holds no count`;
const encoder = new TextEncoder();
const builderBytes = new WeakMap<ArenaRecords, (least: number) => ArenaChunk<Uint8Array>>();

export function grantBuilderBytes(records: ArenaRecords, bytes: (least: number) => ArenaChunk<Uint8Array>): ArenaRecords {
	builderBytes.set(records, bytes);
	return records;
}

interface ReplacedRange {
	readonly node: number;
	readonly site: number;
	readonly side: number;
	readonly offset: number;
	readonly row: number;
}

function byteWord(bytes: Uint8Array, at: number): number {
	return (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0;
}

function detached(slice: string): string {
	if (slice.length < SHORTEST_SLICED_STRING) return slice;
	const joined = ' ' + slice;
	return joined.slice(joined.charCodeAt(0) === SPACE ? 1 : 0);
}

function units(size: number, least: number): void {
	if (!Number.isSafeInteger(size) || size < least) throw new Error(`a built arena cannot allocate ${size} units`);
}

function encodedInto(text: string, data: Uint8Array, at: number): number | undefined {
	if (at > data.length) return undefined;
	const { read, written } = encoder.encodeInto(text, data.subarray(at));
	return read === text.length && ((at + written + 3) & ~3) <= data.length ? written : undefined;
}

interface Marks {
	at(chunk: number): number;
	set(chunk: number, at: number): void;
	reset(chunk: number): void;
}

function ownMarks(): Marks {
	const used: number[] = [];
	return {
		at: (chunk) => used[chunk] ?? 0,
		set: (chunk, at) => void (used[chunk] = at),
		reset: (chunk) => void (used[chunk] = 0)
	};
}

class Chunks<A extends WritableWords | Uint8Array> {
	readonly #make: (length: number, own: boolean) => ArenaChunk<A>;
	readonly #opened: (chunk: number, data: A, meta: Uint8Array, allocation: number) => void;
	readonly #freed: (chunks: readonly number[]) => void;
	readonly #sealed: ((chunk: number, meta: Uint8Array) => void) | undefined;
	readonly #empty: A;
	readonly #first: number | undefined;
	readonly #limit: number;
	readonly #marks: Marks;
	readonly chunks: A[] = [];
	#open = -1;

	constructor(
		make: (length: number, own: boolean) => ArenaChunk<A>,
		opened: (chunk: number, data: A, meta: Uint8Array, allocation: number) => void,
		freed: (chunks: readonly number[]) => void,
		empty: A,
		sizing: { readonly first: number } | { readonly marks: Marks },
		format: CellFormat,
		sealed?: (chunk: number, meta: Uint8Array) => void
	) {
		this.#make = make;
		this.#opened = opened;
		this.#freed = freed;
		this.#sealed = sealed;
		this.#empty = empty;
		this.#limit = 2 ** format.chunkShift;
		this.#first = 'first' in sizing ? Math.min(sizing.first, this.#limit) : undefined;
		this.#marks = 'marks' in sizing ? sizing.marks : ownMarks();
	}

	written(chunk: number): number {
		return this.#marks.at(chunk);
	}

	tail(): { readonly chunk: number; readonly word: number; readonly data: A } | undefined {
		const open = this.#open;
		return open < 0 || !this.has(open) ? undefined : { chunk: open, word: this.#marks.at(open), data: this.chunks[open]! };
	}

	claimTail(size: number): { readonly chunk: number; readonly word: number; readonly data: A } {
		units(size, 0);
		if (this.tail() === undefined) throw new Error(`a built arena has no open chunk to claim ${size} units of`);
		return this.#claim(this.#open, size);
	}

	alloc(size: number, own = false): { readonly chunk: number; readonly word: number; readonly data: A } {
		return this.#claim(this.room(size, own), size);
	}

	room(size: number, own = false): number {
		units(size, 0);
		if (own || size > this.#limit) return this.#push(size, true);
		const open = this.#open;
		if (open < 0 || this.#marks.at(open) + size > this.chunks[open]!.length) {
			const first = this.#first;
			this.#open = this.#push(first === undefined ? size : Math.max(size, open < 0 ? first : Math.min(this.#limit, this.chunks[open]!.length * 2)), false);
		}
		return this.#open;
	}

	wrote(chunk: number, to: number): void {
		if (to > this.chunks[chunk]!.length) throw new Error(`a built arena's chunk ${chunk} came back written to ${to}, past its ${this.chunks[chunk]!.length} units`);
		this.#marks.set(chunk, to);
	}

	#claim(chunk: number, size: number): { readonly chunk: number; readonly word: number; readonly data: A } {
		const word = this.#marks.at(chunk);
		const data = this.chunks[chunk]!;
		if (word + size > data.length) throw new Error(`a built arena's chunk ${chunk} came back with ${data.length - word} units of room, short of ${size}`);
		this.#marks.set(chunk, word + size);
		return { chunk, word, data };
	}

	#push(length: number, own: boolean): number {
		const { chunk, allocation, data, meta, freed, sealed } = this.#make(length, own);
		if (freed.length !== 0) this.#freed(freed);
		if (sealed !== undefined) this.#sealed?.(sealed.chunk, sealed.meta);
		if (chunk === 0 || this.has(chunk)) throw new Error(`a built arena's new chunk came back as chunk ${chunk}, which it already holds or names none`);
		this.chunks[chunk] = data;
		this.#marks.reset(chunk);
		this.#opened(chunk, data, meta, allocation);
		return chunk;
	}

	forget(chunk: number): void {
		if (this.chunks[chunk] === undefined) return;
		this.chunks[chunk] = this.#empty;
		this.#marks.reset(chunk);
	}

	vacate(chunk: number): void {
		if (this.released(chunk)) delete this.chunks[chunk];
	}

	has(chunk: number): boolean {
		const data = this.chunks[chunk];
		return data !== undefined && data.length !== 0;
	}

	current(chunk: number, data: unknown): boolean {
		return this.chunks[chunk] === data && this.has(chunk);
	}

	released(chunk: number): boolean {
		return this.chunks[chunk]?.length === 0;
	}

	holds(chunk: number, unit: number, length: number): boolean {
		return this.has(chunk) && unit + length <= this.#marks.at(chunk);
	}
}

interface CountTable {
	head: Uint32Array;
	bits: Uint32Array;
	ranks: Uint16Array;
	counts: Uint8Array;
	ranked: number;
}

function countViews(meta: Uint8Array, words: number): Omit<CountTable, 'ranked'> {
	const blocks = Math.ceil(words / 64);
	const counts = 8 + blocks * 8 + Math.ceil(blocks / 2) * 4;
	return {
		head: new Uint32Array(meta.buffer, meta.byteOffset, 2),
		bits: new Uint32Array(meta.buffer, meta.byteOffset + 8, blocks * 2),
		ranks: new Uint16Array(meta.buffer, meta.byteOffset + 8 + blocks * 8, blocks),
		counts: new Uint8Array(meta.buffer, meta.byteOffset + counts, meta.byteLength - counts)
	};
}

function popcount(word: number): number {
	let x = word - ((word >>> 1) & 0x55555555);
	x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
	x = (x + (x >>> 4)) & 0x0f0f0f0f;
	return Math.imul(x, 0x01010101) >>> 24;
}

const sideHolds = new WeakMap<object, Map<string, readonly TreeToken[]>>();

const sidesIn = (table: object): object => {
	const { token } = table as TreeHandle;
	return token === undefined ? table : nativeTreeOf(token);
};

export function copySideHolds(from: NativeTree, to: NativeTree): NativeTree {
	const held = sideHolds.get(from);
	if (held !== undefined) sideHolds.set(to, new Map(held));
	return to;
}
const NO_ERRORS: readonly unknown[] = Object.freeze([]);
const BUILT_OWNER: NoReadRoute = NO_READ_ROUTES[0];
const UNREAD = -1;
const SIDES_AFTER_SLOTS = 2 ** 40;
const UNSCOPED = unreadIn(0);
const OUTSIDE_ARENA: SideRoute = Object.freeze({ link: Object.freeze(startOf(UNREAD, 0, 0, OTHER_READ)), step: NO_STEP });
const UNROUTED_VIEW = 'this view of a read was reached by no route from its root, so it names no read';
const DISPOSED_ENGINE = 'engine disposed; write it through a live engine';
const NO_VIEW = "a side of an arena's node is read through a view of the node, and no view was given";

function noLongerHolds(holder: number, node: string): string {
	return `the record at ${holder} no longer holds ${node} where its route says`;
}

function isSameSpan(one: ByteSpan, other: ByteSpan): boolean {
	return one.start === other.start && one.end === other.end;
}

function noRoot(at: number): string {
	return `the record at ${at} is not the root its route starts at`;
}

function noStep(at: number): string {
	return `the route to the record at ${at} names no step from its holder, so nothing says which slot holds it`;
}

function startOf(at: number, allocation: number, scope: number, read: Link['read']): RouteRoot {
	const start = { link: null, word: OWN_LINK, item: -1, at, allocation, read, root: undefined as RouteRoot | undefined, scope, owner: undefined, layout: undefined };
	start.root = start as RouteRoot;
	return start as RouteRoot;
}

function unreadIn(scope: number): RouteRoot {
	return Object.freeze(startOf(UNREAD, 0, scope, BUILT_OWNER));
}

function topOf(from: Link): Link {
	let top = from;
	while (top.link !== null) top = top.link;
	return top;
}

function stepsFromTop(from: Link, format: CellFormat): { readonly top: Link; readonly steps: readonly number[] } {
	const steps: number[] = [];
	let top = from;
	for (; top.link !== null; top = top.link) {
		if (top.word >= 0) steps.push(top.item, top.word);
		else {
			const { site, side } = sideOfStep(top.word, format);
			steps.push(top.item, SIDES_AFTER_SLOTS + format.sideCodes[side]);
			if (site !== undefined) steps.push(site[1], site[0]);
		}
	}
	return { top, steps: steps.reverse() };
}

function precedes(one: Link, other: Link | null, made: Link | undefined, format: CellFormat): boolean {
	if (other === null) return false;
	const [first, second] = [stepsFromTop(one, format), stepsFromTop(other, format)];
	if (first.top !== second.top) return first.top === made;
	const at = first.steps.findIndex((step, n) => step !== second.steps[n]);
	return at >= 0 ? at >= second.steps.length ? false : first.steps[at]! < second.steps[at]! : first.steps.length < second.steps.length;
}

export interface OwnerRoute {
	readonly start: RouteRoot;
	readonly steps: readonly RouteStep[];
}

type Placed = { -readonly [K in keyof Routed]-?: NonNullable<Routed[K]> };

const RELEASED_WORDS = new Uint32Array(0);
const RELEASED_BYTES = new Uint8Array(0);
const EMPTY_ROW = new Uint32Array(0);
const NO_BUILT_SIDE: BuiltSide = { sides: undefined, delimiter: undefined, separator: undefined, flanks: undefined, slots: undefined };
const NO_WORDS: readonly number[] = [];
const NO_RECORDS = "a side names an arena's record, and its engine keeps no arena";
const OTHER_ENGINE_RECORD = "cannot write another engine's record into a side: a side holds only its holder's engine's records";

export type BuiltPlaceRow =
	| readonly [word: number]
	| readonly [word: number, bit: number, storageKey: string]
	| readonly [side: 'side', delimiter: boolean, separator: boolean]
	| readonly [word: number, run: boolean, storageKey: string];

type CellPlace = Extract<BuiltPlaceRow, readonly [number, boolean, string]>;

function heldBy(cell: RecordCell): number | undefined {
	return cell.form === 'child' ? cell.at : cell.form === 'leaf' || cell.form === 'text' ? cell.text : undefined;
}

function isCellPlace(row: BuiltPlaceRow): row is CellPlace {
	return row.length === 3 && typeof row[0] === 'number' && typeof row[1] === 'boolean';
}

type FlagPlace = Extract<BuiltPlaceRow, readonly [number, number, string]>;

export function isFlagPlace(place: BuiltPlaceRow): place is FlagPlace {
	return place.length === 3 && typeof place[1] === 'number';
}

export interface BuiltViews {
	readonly words: Readonly<Record<number, number>>;
	readonly places: Readonly<Record<number, readonly BuiltPlaceRow[]>>;
	readonly leaves: Readonly<Record<number, LeafMaker>>;
}

interface RecordSides {
	readonly layout: number;
	readonly rows: EditableRows;
}

interface RecordCopy {
	readonly record: BuiltPlace;
	readonly from: number;
	readonly kind: number;
}

interface LeafHolder {
	readonly holder: number;
	readonly rows: SideRowsHead | undefined;
	readonly under: number;
	readonly own: CellSite | undefined;
	readonly kind: number;
	replaced: ReplacedRange[] | undefined;
	place: CellPlace | undefined;
	near: number;
	list: { readonly word: number; readonly len: number; readonly words: ChunkWords; readonly start: number } | undefined;
}

export class Arena {
	#placing = 0;
	#leafHolder: LeafHolder | undefined;
	readonly format: CellFormat;
	readonly owner: object;
	readonly kinds: KindView;
	readonly tree: TreeHandle & Required<Pick<TreeHandle, 'triviaSide' | 'writeTriviaSide' | 'unitSides' | 'writeUnitSides'>>;
	readonly token: TreeToken;
	readonly #wrap: Wrap;
	readonly #rootsWithoutView = new WeakMap<object, number>();
	readonly #handle: TreeEngineHandle;
	readonly #views: BuiltViews;
	readonly #words: Chunks<WritableWords>;
	readonly #bytes: Chunks<Uint8Array>;
	readonly #refs: Chunks<WritableWords>;
	readonly #heads: (Uint32Array | undefined)[] = [];
	readonly #tables: (CountTable | undefined)[] = [];
	readonly #cells: (Uint32Array | undefined)[] = [];
	readonly #bump: ArenaRecords['bump'];
	readonly #copy: ArenaRecords['copy'];
	readonly #batch = new Uint32Array(COPIED_AT + 16);
	readonly #release: (at: number, held: number, movesCount: boolean) => void;
	readonly #cross: ArenaRecords['cross'];
	readonly #crossKeepingFailure: ArenaRecords['crossKeepingFailure'];
	#releaseCount = 0;
	readonly #wordMask: number;
	readonly #releasedBit: number;
	readonly #layoutBits: Readonly<Record<TriviaSideName, number>>;
	#sidesReplaced = false;
	readonly #read: ArenaRecords['read'];
	readonly #entryText: ArenaRecords['entryText'];
	readonly #parse: ArenaRecords['parse'];
	readonly #parsedChunks: (WritableWords | Uint8Array | undefined)[] = [];
	readonly #roots = new Map<number, RouteRoot>();
	readonly #errors = new Map<number, readonly unknown[]>();
	readonly #allocations: number[] = [];
	readonly #pool = new Map<string, number>();
	readonly #poolTexts: (string[] | undefined)[] = [];
	readonly #builtTexts: (Map<number, BuiltText> | undefined)[] = [];
	readonly #textRefAt: (Map<number, KnownText> | undefined)[] = [];
	readonly #counted: (Set<number> | undefined)[] = [];
	readonly #sourceTexts: (Map<number, SourceText> | undefined)[] = [];
	readonly #textRefChunks: (TextRefChunk | undefined)[] = [];
	readonly #unitSpan: ArenaRecords['unitSpan'];
	readonly #exemplars: object[] = [];
	readonly #minted: number[] = [];
	readonly #mintedWords: (WritableWords | undefined)[] = [];
	readonly #published: MintedRange[] = [];
	#mintedCount = 0;
	#scopeStart = 0;
	readonly #commits: CommitMark[] = [];
	#commitCount = 0;
	readonly #moved: (object | undefined)[] = [];
	#movedCount = 0;
	readonly #overwritten = new Map<number, OwnSide>();
	#scopes = 0;
	#unread = UNSCOPED;
	#updated: RouteRoot | undefined;
	#receiver: object | undefined;
	#rewritten: object | undefined;
	#repeated = false;
	readonly #sharedAt: number[] = [];
	readonly #claims: Claim[] = [];

	constructor(records: ArenaRecords, wrap: Wrap, handle: TreeEngineHandle, views: BuiltViews) {
		const { format, owner, kinds, words, textRefs, bump, copy, release, cross, crossKeepingFailure, onFreed, read, entryText, parse, unitSpan, query, snapshotLayouts, slotLayouts, slotSeparator, isEmpty } = records;
		const bytes = builderBytes.get(records);
		if (bytes === undefined) throw new Error("an arena's records carry no grant of its builder chunks");
		this.format = format;
		this.#wordMask = wordMaskOf(format);
		this.#releasedBit = format.released;
		this.#layoutBits = { leading: headerSideBits(format, 'leading'), trailing: headerSideBits(format, 'trailing'), inner: headerSideBits(format, 'inner') };
		this.owner = owner;
		this.kinds = kinds;
		this.#bump = bump;
		this.#copy = copy;
		this.#release = (at, held, movesCount) => {
			if (movesCount) this.#releaseCount++;
			this.#leafHolder = undefined;
			release(at, held);
		};
		this.#cross = cross;
		this.#crossKeepingFailure = crossKeepingFailure;
		this.#read = read;
		this.#entryText = entryText;
		this.#parse = parse;
		this.#wrap = wrap;
		this.#handle = handle;
		this.#views = views;
		this.#unitSpan = unitSpan;
		this.token = mintTreeToken(0);
		this.tree = {
			arena: this,
			token: this.token,
			query,
			snapshotLayouts,
			slotLayouts,
			slotSeparator,
			isEmpty,
			triviaSide: (at, side, holder) => {
				const entries = this.readSide(at, side);
				if (entries === undefined || entries.length === 0) return entries;
				return readEntries(this.tree, entries, { link: this.#linkFrom(holder), step: this.#sideStep(at, side) });
			},
			writeTriviaSide: (at, read, side, entries, holder) => this.writeSide(at, side, entries, read, holder),
			unitSides: (at, holder) => {
				const units = this.readUnitSides(at);
				if (units.length === 0) return units;
				const link = this.#linkFrom(holder);
				const kind = this.kindAt(keyName(at, this.format.nodeId).node);
				return readUnits(this.tree, units, (unit, side) => {
					const { word, item } = this.#slotSite(kind, unit.slot, unit.item);
					return { link, step: sideStep(siteKey(word, item, side, this.format)!) };
				});
			},
			writeUnitSides: (at, read, units, holder) => this.writeUnitSides(at, units, read, holder)
		};
		registerTree(this.token, this.tree);
		bindTree(this.tree, handle);
		const freed = (chunks: readonly number[]): void => this.#sweep(chunks);
		onFreed(freed);
		this.#words = new Chunks(
			words,
			(chunk, data, meta, allocation) => {
				this.#allocations[chunk] = allocation;
				this.#tables[chunk] = { ...countViews(meta, data.length), ranked: 0 };
			},
			freed,
			RELEASED_WORDS,
			{ first: format.firstChunkWords },
			format,
			(chunk, meta) => Object.assign(this.#tables[chunk]!, countViews(meta, this.#words.chunks[chunk]!.length))
		);
		const marks: Marks = {
			at: (chunk) => this.#cells[chunk]?.[STRINGS_WRITTEN_WORD] ?? 0,
			set: (chunk, at) => void (this.#cells[chunk]![STRINGS_WRITTEN_WORD] = at),
			reset: () => undefined
		};
		this.#bytes = new Chunks(
			bytes,
			(chunk, data, meta) => {
				this.#cells[chunk] = new Uint32Array(meta.buffer, meta.byteOffset, STRINGS_WRITTEN_WORD + 1);
				this.#heads[chunk] = new Uint32Array(data.buffer, data.byteOffset, data.byteLength >>> 2);
			},
			freed,
			RELEASED_BYTES,
			{ marks },
			format
		);
		this.#refs = new Chunks(textRefs, (chunk, data, meta) => void this.#keepTextRefs(chunk, { refs: data, meta }), freed, RELEASED_WORDS, { marks }, format);
	}

	#keepTextRefs(chunk: number, read: TextRefChunk): TextRefChunk {
		this.#cells[chunk] = new Uint32Array(read.meta.buffer, read.meta.byteOffset, STRINGS_WRITTEN_WORD + 1);
		return (this.#textRefChunks[chunk] = read);
	}

	#sweep(chunks: readonly number[]): void {
		for (const chunk of chunks) {
			for (const { kind, entry, built } of this.#textRefAt[chunk]?.values() ?? []) {
				const texts = this.#builtTexts[kind];
				if (texts?.get(entry) === built) texts.delete(entry);
			}
			for (const text of this.#poolTexts[chunk] ?? []) if (this.#pool.get(text) !== undefined && chunkOf(this.#pool.get(text)!, this.format) === chunk) this.#pool.delete(text);
			this.#poolTexts[chunk] = undefined;
			this.#counted[chunk] = undefined;
			this.#words.forget(chunk);
			this.#bytes.forget(chunk);
			this.#refs.forget(chunk);
			this.#tables[chunk] = undefined;
			this.#allocations[chunk] = 0;
			const read = this.#parsedChunks[chunk];
			if (read !== undefined) this.#parsedChunks[chunk] = read instanceof Uint8Array ? RELEASED_BYTES : RELEASED_WORDS;
			this.#cells[chunk] = undefined;
			this.#heads[chunk] = undefined;
			this.#textRefAt[chunk] = undefined;
			for (const text of this.#sourceTexts[chunk]?.values() ?? []) {
				this.#errors.delete(text.at);
				text.native = undefined;
				text.raw = null;
				text.text = null;
				text.table = null;
			}
			this.#sourceTexts[chunk] = undefined;
			this.#textRefChunks[chunk] = undefined;
		}
	}

	engine(): EngineIdentity {
		return this.#handle.current;
	}

	#place(size: number, count: number, own = false): BuiltPlace {
		const { chunk, word, data } = this.#words.alloc(size, own);
		const table = this.#tables[chunk]!;
		const ordinal = table.head[1]!;
		if (ordinal >= table.counts.length) throw new Error(`a built chunk holds ${table.counts.length} entries, so it has no count for entry ${ordinal}`);
		table.head[1] = ordinal + 1;
		table.head[0] = table.head[0]! + 1;
		const block = word >>> 6;
		while (table.ranked <= block) table.ranks[table.ranked++] = ordinal;
		table.bits[(block << 1) | ((word >>> 5) & 1)]! |= 1 << (word & 31);
		table.counts[ordinal] = count;
		return { data, base: word, at: addressOf(chunk, word, this.format), words: size };
	}

	#mint(size: number): BuiltPlace {
		const place = this.#place(size, this.format.countOwned | 1);
		if (this.#scopes > 0 || this.#commits.length > 0) this.#recordMinted(place.at, place.data);
		return place;
	}

	#recordMinted(at: number, words: WritableWords): void {
		this.#minted[this.#mintedCount] = at;
		this.#mintedWords[this.#mintedCount++] = words;
	}

	call<T>(build: () => T): T {
		return this.#run(build, true);
	}

	scope<T>(build: () => T): T {
		return this.#run(build, this.#scopes === 0);
	}

	#run<T>(build: () => T, publishes: boolean): T {
		const minted = this.#mintedCount;
		const moved = this.#movedCount;
		const overwritten = this.#overwritten.size;
		const claims = this.#claims.length;
		const shared = this.#sharedAt.length;
		if (this.#scopes === 0) this.#scopeStart = minted;
		this.#scopes++;
		try {
			const built = build();
			if (publishes) {
				this.#settlePlaces(built, claims, shared, moved);
				if (this.#overwritten.size > overwritten) this.#forgetOverwritten(overwritten);
				if (this.#scopes > 1) this.#keepPublished(minted);
			}
			return built;
		} catch (error) {
			this.#claims.length = claims;
			this.#sharedAt.length = shared;
			this.#abandon(minted, moved, overwritten);
			throw error;
		} finally {
			if (--this.#scopes === 0) {
				if (this.#commits.length === 0) this.#forgetMinted(0);
				this.#published.length = 0;
			}
		}
	}

	#keepPublished(minted: number): void {
		this.#dropPublished(minted);
		this.#published.push({ from: minted, to: this.#mintedCount });
		this.#scopeStart = this.#mintedCount;
	}

	#dropPublished(minted: number): readonly MintedRange[] {
		const first = this.#published.findIndex(({ from }) => from >= minted);
		return first < 0 ? [] : this.#published.splice(first);
	}

	#abandon(minted: number, moved: number, overwritten: number): void {
		for (const [at, given] of [...this.#overwritten].slice(overwritten)) {
			this.#overwritten.delete(at);
			this.#dropSide(this.#writeOwnSide(at, given));
		}
		for (let n = this.#movedCount - 2; n >= moved; n -= 2) {
			const node = this.#moved[n] as RecordHandle;
			this.#unplace(node, this.#moved[n + 1] as RouteRoot);
			this.#giveBack(node.$at);
		}
		const published = this.#dropPublished(minted);
		const kept: (readonly [at: number, words: WritableWords])[] = [];
		for (let n = this.#mintedCount - 1; n >= minted; n--) {
			if (published.some(({ from, to }) => from <= n && n < to)) kept.push([this.#minted[n]!, this.#mintedWords[n]!]);
			else this.release(this.#minted[n]!);
		}
		this.#forgetMoved(moved);
		this.#forgetMinted(minted);
		for (const [at, words] of kept.reverse()) this.#recordMinted(at, words);
		if (kept.length > 0) this.#published.push({ from: minted, to: this.#mintedCount });
	}

	#writeOwnSide(at: number, { header, side }: OwnSide): OwnSide {
		const words = this.#chunk(at, 2);
		const base = wordOf(at, this.format);
		const held = { header: words[base]!, side: words[base + 1]! };
		words[base] = header;
		words[base + 1] = side;
		return held;
	}

	#dropSide({ side }: OwnSide): void {
		if (side !== 0) this.drop(side, this.format.held.side);
	}

	#forgetOverwritten(from: number): void {
		for (const [at, given] of [...this.#overwritten].slice(from)) {
			this.#overwritten.delete(at);
			this.#dropSide(given);
		}
	}

	#asGiven<T>(at: number, read: () => T): T {
		const given = this.#overwritten.get(at);
		if (given === undefined) return read();
		const held = this.#writeOwnSide(at, given);
		try {
			return read();
		} finally {
			this.#writeOwnSide(at, held);
		}
	}

	#forgetMinted(from: number): void {
		for (let n = from; n < this.#mintedCount; n++) this.#mintedWords[n] = undefined;
		this.#mintedCount = from;
	}

	#forgetMoved(from: number): void {
		for (let n = from; n < this.#movedCount; n++) this.#moved[n] = undefined;
		this.#movedCount = from;
	}

	refuseUpdateInBuild(): void {
		if (this.#scopes > 0) throw new Error(UPDATE_IN_BUILD);
	}

	attempt<T>(build: () => T): T {
		if (this.#scopes > 0) throw new Error(CALLBACK_IN_BUILD);
		const mark = this.#open();
		let built: T;
		try {
			built = build();
		} catch (error) {
			this.#settle(mark, false);
			throw error;
		}
		this.#settle(mark, true);
		return built;
	}

	#settle(mark: CommitMark, keepAll: boolean): void {
		for (let top = this.#commits.at(-1); top !== undefined && top !== mark; top = this.#commits.at(-1)) this.#close(top, false);
		this.#close(mark, keepAll);
	}

	#open(): CommitMark {
		const mark: CommitMark = { unread: unreadIn(++this.#commitCount), minted: this.#mintedCount, kept: new Set(), closed: false };
		this.#commits.push(mark);
		this.#unread = mark.unread;
		return mark;
	}

	commit(): CommitScope {
		if (this.#scopes > 0) throw new Error(SCOPE_IN_BUILD);
		const mark = this.#open();
		return {
			keep: <N extends object>(node: N): N => this.#keep(mark, node),
			[Symbol.dispose]: () => this.#close(mark, false)
		};
	}

	#keep<N extends object>(mark: CommitMark, node: N): N {
		if (mark.closed || !isLive(this.#handle.current)) throw new Error(`keep: commit scope ${mark.unread.scope} is closed, so it keeps nothing more`);
		const arena = handleArenaOf(node);
		if (arena === undefined) return node;
		if (arena !== this) throw new Error('an engine keeps only the nodes its own builders returned');
		if (!isRecordPosition(node)) return node;
		resolveRoot(node);
		const at = node.$at;
		if (this.parsed(at) && !this.isRoot(at)) return node;
		this.refuseReleased(this.liveAt(node));
		if (!this.#ownedByHandle(at)) this.#giveBack(at);
		mark.kept.add(at);
		return node;
	}

	#ownedByHandle(at: number): boolean {
		const { counts, index } = this.#countAt(at);
		return (counts[index]! & this.format.countOwned) !== 0 && (counts[index]! & this.format.countSaturated) !== 0;
	}

	#close(mark: CommitMark, keepAll: boolean): void {
		if (mark.closed) return;
		if (!isLive(this.#handle.current)) {
			for (const open of this.#commits) open.closed = true;
			this.#commits.length = 0;
			this.#unread = UNSCOPED;
			return;
		}
		const inner = this.#commits.at(-1)!;
		if (inner !== mark) throw new Error(`commit scope ${mark.unread.scope} closed while scope ${inner.unread.scope}, opened inside it, is still open: close scope ${inner.unread.scope} first`);
		if (this.#scopes > 0) throw new Error(`commit scope ${mark.unread.scope} closed while a build is running`);
		this.#commits.pop();
		this.#unread = this.#commits.at(-1)?.unread ?? UNSCOPED;
		mark.closed = true;
		if (keepAll) {
			if (this.#commits.length > 0) return;
			this.#forgetMinted(mark.minted);
			return;
		}
		const keptAt: number[] = [];
		const keptWords: WritableWords[] = [];
		for (let n = mark.minted; n < this.#mintedCount; n++) {
			const at = this.#minted[n]!;
			const words = this.#mintedWords[n]!;
			if (!this.#current(at, words)) continue;
			if (mark.kept.has(at) || this.#kept(at)) {
				keptAt.push(at);
				keptWords.push(words);
			} else if (this.#ownedByHandle(at)) this.release(at);
		}
		this.#forgetMinted(mark.minted);
		if (this.#commits.length === 0) return;
		for (let n = 0; n < keptAt.length; n++) this.#recordMinted(keptAt[n]!, keptWords[n]!);
	}

	#current(at: number, words: WritableWords): boolean {
		const chunk = chunkOf(at, this.format);
		return this.#words.current(chunk, words) || (this.#parsedChunks[chunk] === words && words.length !== 0);
	}

	#giveBack(at: number): void {
		this.#crossReleases();
		const { counts, index } = this.#countAt(at);
		this.#countOneMore(at, counts, index);
		counts[index] = counts[index]! | this.format.countOwned;
	}

	#crossReleases(): void {
		this.#cross();
	}

	#countOneMore(at: number, counts: Uint8Array, index: number): void {
		const byte = counts[index]!;
		const count = byte & this.format.countSaturated;
		if (count === 0) throw new Error(releasedRecord(at));
		if (count === this.format.countSaturated) this.#bump(at);
		else counts[index] = byte + 1;
	}

	#countAt(at: number): CountAt {
		const counted = this.#countedAt(at);
		if (counted === undefined) throw new Error(releasedRecord(at));
		return counted;
	}

	#countedAt(at: number): CountAt | undefined {
		const table = this.#liveTable(chunkOf(at, this.format));
		return table === undefined ? undefined : this.#countIn(table, at);
	}

	#liveTable(chunk: number): CountTable | undefined {
		const live = this.#words.has(chunk) || (this.#parsedWords(chunk)?.length ?? 0) !== 0;
		const table = this.#tables[chunk];
		return table === undefined || !live ? undefined : table;
	}

	#countIn(table: CountTable, at: number): CountAt {
		const word = wordOf(at, this.format);
		const block = word >>> 6;
		const bit = word & 63;
		const lo = table.bits[block << 1]!;
		const hi = table.bits[(block << 1) | 1]!;
		const starts = bit < 32 ? (lo >>> bit) & 1 : (hi >>> (bit - 32)) & 1;
		if (starts === 0) throw new Error(`no built entry starts at ${at}`);
		const ordinal = table.ranks[block]! + (bit < 32 ? popcount(lo & ((1 << bit) - 1)) : popcount(lo) + popcount(hi & ((1 << (bit - 32)) - 1)));
		if (ordinal >= table.counts.length) throw new Error(`the built entry at ${at} has no count`);
		return { counts: table.counts, index: ordinal };
	}

	place(node: RecordHandle, record: BuiltDraft, word: number, item: number): number {
		const at = node.$at;
		if (this.#take(node)) {
			this.#placeAt(node, this.#startIn(record), word, item);
			return at;
		}
		const own = this.placeCopy(at, record);
		if (this.#placedHere(node)) this.#claim(node, this.#placeOf(own, this.#startIn(record), word, item));
		return own;
	}

	placeCopy(at: number, record: BuiltDraft): number {
		const own = this.#asGiven(at, () => this.#ownCell(builtCell(at), false)) >>> 2;
		if (record.copyOf !== undefined) (record.origins ??= new Map()).set(own, at);
		return own;
	}

	#ownCell(cell: number, run: boolean): number {
		return this.#ownCells([cell, run ? this.format.held.run : this.format.held.record])[COPIED_AT]!;
	}

	#ownCells(cells: readonly number[]): WritableWords {
		const batch = COPIED_AT + cells.length > this.#batch.length ? new Uint32Array(COPIED_AT + cells.length) : this.#batch.fill(0);
		batch.set(cells, COPIED_AT);
		try {
			for (let words = 1; words !== 0; batch[3] = 1) {
				const chunk = this.#words.room(words, words >= this.format.longRunWords);
				const table = this.#tables[chunk]!;
				const from = this.#words.written(chunk);
				batch[0] = chunk;
				batch[1] = from;
				batch[2] = table.ranked;
				try {
					words = this.#copy(batch);
				} finally {
					this.#words.wrote(chunk, batch[1]!);
					table.ranked = batch[2]!;
				}
				if (words !== 0 && batch[3] === 1 && batch[1] === from) throw new Error(`a copy found no room for ${words} words in the chunk opened for them`);
			}
		} catch (error) {
			for (let n = 0; n < cells.length; n += 2) {
				const own = batch[COPIED_AT + n]!;
				if (own !== cells[n]) this.dropCell(own, cells[n + 1] === this.format.held.run);
			}
			throw error;
		}
		return batch;
	}

	#movable(node: RecordHandle): CountAt | undefined {
		const { $at: at, $link: link, $cellWord: word } = node;
		if (word !== OWN_LINK || link == null || link.link !== null || this.parsed(at) || link === this.#updated || this.#isReceiver(node)) return undefined;
		if (isBeingUpdated(link)) throw new Error(PLACED_WHILE_UPDATED);
		if ((link as RouteRoot).scope < this.#unread.scope) return undefined;
		this.#crossReleases();
		const count = this.#countAt(at);
		return (count.counts[count.index]! & this.format.countOwned) === 0 || this.#kept(at) ? undefined : count;
	}

	#take(node: RecordHandle): boolean {
		const count = this.#movable(node);
		if (count === undefined) return false;
		count.counts[count.index] = count.counts[count.index]! & ~this.format.countOwned;
		return true;
	}

	#untake(at: number): void {
		const { counts, index } = this.#countAt(at);
		counts[index] = counts[index]! | this.format.countOwned;
	}

	#claim(node: RecordHandle, place: RouteRoot): Claim {
		const claim: Claim = { node, place, made: undefined };
		this.#claims.push(claim);
		return claim;
	}

	#settlePlaces(built: unknown, claims: number, shared: number, moved: number): void {
		this.#settleClaims(built, claims);
		this.#settleShared(shared);
		if (this.#movedCount === moved) return;
		if (isInCallback()) for (let n = moved; n < this.#movedCount; n += 2) noteChange(ownStartOf(this.#moved[n]!));
		this.#forgetMoved(moved);
	}

	#settleClaims(built: unknown, from: number): void {
		if (this.#claims.length === from) return;
		const claims = this.#claims.splice(from);
		const result = isRecordPosition(built) ? (built as RecordHandle) : undefined;
		const link = result === undefined ? null : this.linkOf(result);
		const top = link === null ? undefined : topOf(link);
		const succeeding: (Claim & { readonly unplaced: boolean })[] = [];
		let exchanged = false;
		for (const claim of this.#firstClaims(claims, top)) {
			const { node, place, made } = claim;
			const unplaced = this.#take(node);
			if (!unplaced && !precedes(place, this.linkOf(node), top, this.format)) continue;
			this.#releaseCount++;
			if (made === undefined && this.#exchange(node, place)) exchanged = true;
			else succeeding.push({ ...claim, unplaced });
		}
		for (const { node, place, made, unplaced } of succeeding) {
			const at = node.$at;
			this.#succeed(node, place);
			if (made !== undefined) this.#refresh(node);
			if (!unplaced) continue;
			noteChange(ownStartOf(node));
			this.drop(at, this.format.held.record);
		}
		if (exchanged && result !== undefined) this.#refresh(result);
	}

	#refresh(view: RecordHandle): void {
		view.$cache = undefined;
		takeMembers(view, this.#viewOf(view.$at, view.$link, view.$cellWord, view.$item));
	}

	#viewOf(at: number, link?: Link | null, word?: number, item?: number): object {
		const view = this.node(at, link, word, item);
		if (!this.parsed(at)) standFor(view, this.#sourceOfBuilt(at));
		return view;
	}

	#firstClaims(claims: readonly Claim[], top: Link | undefined): Iterable<Claim> {
		const first = new Map<object, Claim>();
		for (const claim of claims) {
			const root = ownStartOf(claim.node);
			const known = first.get(root);
			if (known === undefined || precedes(claim.place, known.place, top, this.format)) first.set(root, claim);
		}
		return first.values();
	}

	#exchange(node: RecordHandle, place: RouteRoot): boolean {
		const own = node.$link as RouteRoot;
		const { link, word, item, root } = place;
		if (node.$cellWord !== OWN_LINK || root === OUTSIDE_ARENA.link || topOf(own) !== topOf(place) || this.#overwritten.has(own.at) || this.#overwritten.has(place.at)) return false;
		const [later, laterAt] = this.#cellOf(own.link!.at, own.word, own.item);
		const [first, firstAt] = this.#cellOf(link!.at, word, item);
		[later[laterAt], first[firstAt]] = [first[firstAt]!, later[laterAt]!];
		Object.assign(own, { link, word, item, root });
		return true;
	}

	#cellOf(holder: number, word: number, item: number): readonly [words: WritableWords, at: number] {
		const list = this.#listAt(holder, word, item);
		if (list === 0) return [this.#chunk(holder, word + 1), wordOf(holder, this.format) + word];
		const { run, len } = decodeListCell(this, list);
		return [this.#chunk(run, len), wordOf(run, this.format) + item];
	}

	#listAt(holder: number, word: number, item: number): number {
		if (word < 0) {
			const { site, side } = sideOfStep(word, this.format);
			return this.#placedRow(this.#sideWordOf(holder), packedSite(site, this.format.nodeId), side)!;
		}
		return item >= 0 && this.#cellPlace(this.kindAt(holder), word)[1] ? this.words(holder, word + 1)[wordOf(holder, this.format) + word]! : 0;
	}

	#succeed(node: RecordHandle, next: RouteRoot): void {
		const view = node as Placed;
		if (view.$cellWord !== OWN_LINK || view.$link.at === UNREAD) {
			Object.assign(view, { $at: next.at, $words: this.#chunk(next.at, 1), $cache: undefined, $link: next, $cellWord: OWN_LINK, $item: -1 });
			return;
		}
		const start = view.$link as RouteRoot;
		this.#unplace(node, start);
		this.#replaceStart(start, next);
		this.#follow(node);
	}

	#replaceStart(start: RouteRoot, next: RouteRoot): void {
		const owner: TreeOwner<RouteRoot> = start.owner ?? { start, follow: (view) => this.#follow(view as RecordHandle) };
		owner.start = next;
		next.owner = owner;
		start.owner = owner;
	}

	#placedHere(node: RecordHandle): boolean {
		if (this.#scopes === 0 || this.parsed(node.$at)) return false;
		const { $link: link, $cellWord: word } = node;
		const holder = word === OWN_LINK ? link?.link : link;
		return holder != null && holder.at !== UNREAD && !this.parsed(holder.at) && this.#mintedHere(holder.at);
	}

	#placeOf(at: number, holder: Link, word: number, item: number): RouteRoot {
		const place = startOf(at, this.#allocationOf(at), this.#unread.scope, BUILT_OWNER);
		place.link = holder;
		place.word = word;
		place.item = item;
		place.root = holder.root;
		return place;
	}

	#placeAt(node: RecordHandle, holder: Link, word: number, item: number): void {
		const own = node.$link as RouteRoot;
		if (this.#scopes > 0) {
			this.#moved[this.#movedCount++] = node;
			this.#moved[this.#movedCount++] = own;
		}
		if (own.at === UNREAD) {
			const view = node as Placed;
			view.$link = holder;
			view.$cellWord = word;
			view.$item = item;
		} else {
			own.link = holder;
			own.word = word;
			own.item = item;
			own.root = holder.root;
		}
		if (this.#scopes === 0) noteChange(ownStartOf(node));
	}

	#unplace(node: RecordHandle, own: RouteRoot): void {
		if (own.at === UNREAD) {
			const view = node as Placed;
			view.$link = own;
			view.$cellWord = OWN_LINK;
			view.$item = -1;
			return;
		}
		own.link = null;
		own.word = OWN_LINK;
		own.item = -1;
		own.root = own;
	}

	#startIn(record: BuiltDraft): RouteRoot {
		return (record.start ??= startOf(record.at, this.#allocations[chunkOf(record.at, this.format)]!, this.#unread.scope, BUILT_OWNER));
	}

	/** Takes one more count of the entry at `at`, a builder's or a read's, for a holder that only names it: a count the handle naming it holds stays with that handle. */
	hold(at: number): void {
		this.#crossReleases();
		const { counts, index } = this.#countAt(at);
		this.#countOneMore(at, counts, index);
	}

	#kept(held: unknown): boolean {
		return this.#commits.length > 0 && this.#commits.some((mark) => mark.kept.has(held));
	}

	/** Holds once more what the cell `cell` names: a record or run, or the TextRef chunk of a leaf or captured text. */
	holdCell(cell: number): void {
		if (cell === 0) return;
		const at = cell >>> 2;
		const chunk = chunkOf(at, this.format);
		if (chunk === 0) return;
		if (this.textRefs(at) === undefined) this.hold(at);
		else this.holdText(at);
	}

	/** Takes one more count of the TextRef chunk the TextRef at `at` lies in, or of the string chunk an entry at `at` lies in, a builder's or a read's. */
	holdText(at: number): void {
		this.#crossReleases();
		this.#countText(at);
	}

	#countText(at: number): void {
		const cells = this.#countsOf(chunkOf(at, this.format));
		if (cells === undefined || cells.length === 0) throw new Error(releasedRecord(at));
		cells[0] = cells[0]! + 1;
	}

	/** The count words of the TextRef or string chunk `chunk`, a read's opened at its first count. */
	#countsOf(chunk: number): Uint32Array | undefined {
		const known = this.#cells[chunk];
		if (known !== undefined) return known;
		const read = this.#parsedChunk(chunk);
		if (read instanceof Uint8Array && read.length !== 0) this.#cells[chunk] = new Uint32Array(read.buffer, read.byteOffset, STRINGS_WRITTEN_WORD + 1);
		return this.#cells[chunk];
	}

	/** Drops the count the cell `cell` held of what it names, a run for a list's cell; the native release frees what that leaves unheld. */
	dropCell(cell: number, list: boolean): void {
		if (cell === 0) return;
		const at = cell >>> 2;
		const chunk = chunkOf(at, this.format);
		if (chunk === 0) return;
		if (this.textRefs(at) !== undefined) {
			const cells = this.#cells[chunk];
			if (cells === undefined || cells.length === 0) throw new Error(releasedRecord(at));
			if (cells[0]! > 1) cells[0] = cells[0]! - 1;
			else this.#release(at, this.format.held.text, true);
			return;
		}
		this.drop(at, list ? this.format.held.run : this.format.held.record);
	}

	drop(at: number, held: number, movesCount = true): void {
		this.#dropCount(this.#countAt(at), at, held, movesCount);
	}

	/** Releases the count the handle of the record at `at` holds, a builder's or a parse's root's, a no-op when the handle holds none or its chunk was freed. */
	release(at: number): void {
		const root = this.#roots.get(at);
		if (root !== undefined && this.#ownedByHandle(at)) {
			this.#roots.delete(at);
		}
		const counted = this.#countedAt(at);
		if (counted === undefined) return;
		const byte = counted.counts[counted.index]!;
		if ((byte & this.format.countOwned) === 0) return;
		counted.counts[counted.index] = byte & ~this.format.countOwned;
		this.#dropCount(counted, at, this.format.held.record);
	}

	#dropCount({ counts, index }: CountAt, at: number, held: number, movesCount = true): void {
		const byte = counts[index]!;
		const count = byte & this.format.countSaturated;
		if (count === 0 || count === this.format.countSaturated) {
			this.#release(at, held, movesCount);
			return;
		}
		counts[index] = byte - 1;
		if (count === 1) this.#release(at, held | this.format.held.dropped, movesCount);
	}

	/** Releases what the handle `node` holds: its record's count, the count of the parse's root a wrapper with no view of its record holds, or for a leaf not yet placed, the count it holds of each built record its sides park. A record already released, or its count already placed, is passed over, and so is a handle whose record's chunk was freed. A record handle also drops the views its reads cached, so a released view a caller still holds keeps none of its children. */
	releaseHandle(node: object): void {
		if (isRecordPosition(node)) {
			const view = node as RecordHandle;
			resolveRoot(view);
			if (view.$words.length !== 0 && (view.$link == null || !isExpired(view.$link))) this.release(view.$at);
			view.$cache = undefined;
			return;
		}
		const root = this.#rootsWithoutView.get(node);
		if (root !== undefined) {
			this.#rootsWithoutView.delete(node);
			this.release(root);
			return;
		}
	}

	liveAt(node: object): number {
		const view = node as RecordHandle;
		if (view.$cache?.[RELEASE_COUNT] !== this.#releaseCount) {
			resolveRoot(view);
			this.refuseReleasedView(view.$link, view.$at, view.$words, view.$cache);
		}
		return view.$at;
	}

	get releaseCount(): number {
		return this.#releaseCount;
	}

	engineDisposed(): void {
		this.#releaseCount++;
		this.#leafHolder = undefined;
	}

	holdsView(at: number, words: ChunkWords): boolean {
		if (!isLive(this.#handle.current)) return false;
		this.#crossKeepingFailure();
		return this.#heldIn(at, words);
	}

	refuseReleasedRead(at: number, words: ChunkWords): void {
		this.#crossReleases();
		if (this.#heldIn(at, words)) return;
		throw new Error(words.length === 0 ? freedRecord(at) : releasedRecord(at));
	}

	refuseReleasedView(link: Link | null | undefined, at: number, words: ChunkWords, passed: { [RELEASE_COUNT]?: number } | undefined): void {
		if (passed !== undefined && passed[RELEASE_COUNT] === this.#releaseCount) return;
		if (!isLive(this.#handle.current)) return;
		refuseExpiredLink(link);
		this.refuseReleasedRead(at, words);
		if (passed !== undefined) passed[RELEASE_COUNT] = this.#releaseCount;
	}

	#follow(view: RecordHandle): void {
		if (view.$cellWord !== OWN_LINK) return;
		const { start } = view.$link!.root.owner!;
		Object.assign(view, { $at: start.at, $words: this.#chunk(start.at, 1), $cache: undefined, $_layout: undefined, $link: start });
		standFor(view, this.#sourceOfBuilt(start.at));
	}

	/** The key (`nodeKey`) of the node a read left in this arena that the record at `at` was rebuilt from; `undefined` for a read's own record and for one built anew. */
	rebuiltFrom(at: number): number | undefined {
		return this.parsed(at) ? undefined : this.#sourceOfBuilt(at)?.index;
	}

	#sourceOfBuilt(at: number): SourceIdentity | undefined {
		const { nodeId } = this.format;
		const side = sideUnderRows(this, this.words(at, 2)[wordOf(at, this.format) + 1]!);
		const named = side === 0 ? undefined : decodeSideSides(this.words(side, 1), wordOf(side, this.format), this.format);
		if (named === undefined) return undefined;
		const { holder, span } = named;
		const site = named.site === 0 ? undefined : unpackedSite(named.site, nodeId);
		const held = site === undefined ? undefined : this.#cellAt(holder, this.#cellPlace(this.kindAt(holder), site[0]), site[1]);
		return { token: this.token, index: nodeKey(holder, named.site, nodeId), span, kind: held?.form === 'leaf' ? held.kind : this.kindAt(holder) } as SourceIdentity;
	}

	#heldIn(at: number, words: ChunkWords): boolean {
		return words.length !== 0 && (words[at & this.#wordMask]! & this.#releasedBit) === 0;
	}

	/** Refuses the record at `at` once it is released. */
	refuseReleased(at: number): void {
		this.#crossReleases();
		const { counts, index } = this.#countAt(at);
		if ((counts[index]! & this.format.countSaturated) === 0) throw new Error(releasedRecord(at));
	}

	/** The header word of a record of `kind`, its flags `flags`. */
	header(kind: number, flags = 0): number {
		return (withKind(kind, this.format.kindBits) | (flags << this.format.kindBits)) >>> 0;
	}

	/** The kind the header of the record at `at` names. */
	kindAt(at: number): number {
		return headerKind(this.words(at, 1)[wordOf(at, this.format)]!, this.format);
	}

	record(kind: number): BuiltDraft {
		return this.draft(kind, this.#widthOf(kind));
	}

	draft(kind: number, words: number, copyOf?: number, kept?: Readonly<Record<number, unknown>>): BuiltDraft {
		const { data, base, at } = this.#mint(words);
		data[base] = this.header(kind);
		return { data, base, at, words, copyOf, kept, patched: undefined, placedSides: undefined, start: undefined, holds: false, keeps: false, claim: undefined, origins: undefined };
	}

	copy(source: object, kind: number, holds = false): BuiltDraft {
		const ref = arenaRefOf(source);
		if (ref?.at === undefined || ref.arena !== this) throw new Error(`a $with of a kind ${kind} record copies a record of its own engine, not ${foreignValue(source)}`);
		const found = (source as RecordHandle).$type;
		if (found !== kind) throw new Error(`a $with of a kind ${kind} record was handed a record of kind ${found}`);
		const { at } = ref;
		const record = this.#copyOf(at, kind, cacheOf(source as RecordHandle));
		record.data[record.base + 1] = this.#sideOf(this.#asGiven(at, () => this.#builtSideOf(at)));
		const node = source as RecordHandle;
		const rewrites = node === this.#rewritten;
		const survives = rewrites && !this.#repeated && this.#isGiven(node);
		const moves = rewrites && !survives && this.#movable(node) !== undefined;
		if (moves || (rewrites && !survives && this.#placedHere(node))) record.claim = this.#claim(node, this.#startIn(record));
		if (moves) this.#sharedAt.push(record.at);
		record.keeps = holds || survives;
		record.holds = record.keeps || moves;
		return record;
	}

	#copyOf(from: number, kind: number, kept?: Readonly<Record<number, unknown>>): BuiltDraft {
		const record = this.draft(kind, this.#widthOf(kind), from, kept);
		this.#copyCells(record, from, kind, this.#heldCell);
		return record;
	}

	readonly #heldCell = (cell: number): number => {
		this.holdCell(cell);
		return cell;
	};

	#copyCells({ data, base, words: width }: BuiltPlace, from: number, kind: number, copied: (cell: number, run: boolean) => number): void {
		const words = this.#chunk(from, width);
		const start = wordOf(from, this.format);
		for (const place of this.placesOf(kind)) {
			const [word] = place;
			if (word === 'side') continue;
			const held = words[start + word]!;
			if (isFlagPlace(place)) storeFlag(data, base + word, held & (2 ** place[1]));
			else data[base + word] = isCellPlace(place) ? copied(held, place[1]) : held;
		}
	}

	#builtSideOf(at: number): BuiltSide {
		const under = sideUnderRows(this, this.#sideWordOf(at));
		if (under === 0) return NO_BUILT_SIDE;
		const side = decodeBuiltSide(this.words(under, 1), wordOf(under, this.format), this.format);
		if (!this.parsed(at)) return side;
		const { span } = this.#sourceSpan(at);
		const written = side.flanks === undefined ? undefined : this.#writtenRow(this.#replacedOf(this.readOf(at), at), at, 0, 'inner');
		return { ...side, sides: [at, 0, 0, span.start, span.end], flanks: written === undefined ? side.flanks : this.#flanksBeside(side.flanks!, this.#placedRow(this.#sideWordOf(at), 0, 'inner'), this.#rowCells(written)) };
	}

	#flanksBeside(flanks: number, row: number | undefined, given: ArrayLike<number>): number | undefined {
		const comments = (cells: ArrayLike<number>): number[] => Array.from(cells).filter((cell) => chunkOf(cell >>> 2, this.format) !== 0);
		return flanksBeside(flanks, comments(row === undefined ? NO_WORDS : this.#rowCells(row)), new Set(comments(given)));
	}

	#keepFlanks(at: number, row: number | undefined, given: readonly number[]): void {
		const side = this.#builtSideOf(at);
		if (side.flanks === undefined) return;
		const flanks = this.#flanksBeside(side.flanks, row, given);
		if (flanks === side.flanks) return;
		const before = this.#sideWordOf(at);
		const rows = editableRows(decodeSideRows(this, before));
		this.#holdRows(rows);
		const under = this.#sideOf({ ...side, flanks });
		this.#setSideWord(at, under);
		this.#writeOver(at, under, undefined, rows);
		this.drop(before, this.format.held.side);
	}

	#sideOf(side: BuiltSide): number {
		const words = builtSideWords(side, this.format);
		if (words.length === 1) return 0;
		const at = this.push(words, 1);
		if (side.sides !== undefined) this.hold(side.sides[0]!);
		return at;
	}

	writtenPlaces(kind: number): readonly BuiltPlaceRow[] | undefined {
		return this.#views.places[kind];
	}

	placesOf(kind: number): readonly BuiltPlaceRow[] {
		const places = this.writtenPlaces(kind);
		if (places === undefined) throw new Error(`no builder writes records of kind ${kind} slot by slot, so the arena has no places for one`);
		return places;
	}

	/** The words of a run of `length` one-word cells after its length word, which it holds. */
	run(length: number): BuiltPlace {
		const run = this.#place(length + 1, 1, length + 1 >= this.format.longRunWords);
		run.data[run.base] = length;
		return run;
	}

	/** `words` written at a fresh address, `count` holding it: a side record. */
	push(words: readonly number[], count: number): number {
		const place = this.#place(words.length, count);
		place.data.set(words, place.base);
		return place.at;
	}

	/** The pool entry of `text` in a string chunk builders append to, interned by its text alone: its length in bytes, a word, then its UTF-8 bytes, padded to a word. */
	entry(text: string): number {
		const known = this.#pool.get(text);
		if (known !== undefined && this.#bytes.has(chunkOf(known, this.format))) return known;
		const head = this.format.sourceEntry.headBytes;
		const tail = this.#bytes.tail();
		const inPlace = tail === undefined ? undefined : encodedInto(text, tail.data, tail.word + head);
		const bytes = inPlace === undefined ? encoder.encode(text) : undefined;
		const length = inPlace ?? bytes!.length;
		const size = (head + length + 3) & ~3;
		const target = bytes === undefined ? this.#bytes.claimTail(size) : this.#bytes.alloc(size);
		if (bytes !== undefined) target.data.set(bytes, target.word + head);
		this.#heads[target.chunk]![target.word >>> 2] = length;
		const at = addressOf(target.chunk, target.word, this.format);
		this.#pool.set(text, at);
		(this.#poolTexts[target.chunk] ??= []).push(text);
		return at;
	}

	/** The whole TextRef of `kind` naming the pool entry of `text`, interned: each call with an equal kind and text answers the same one. A TextRef chunk counts the string chunk of the entries its TextRefs name once, at the first. */
	textRef(kind: number, text: string): BuiltText {
		const { lengthBits, whole } = this.format.textRef;
		const most = 2 ** (32 - lengthBits) - 1;
		if (checkedKindId(kind) > most) throw new RangeError(`a TextRef's head holds a kind up to ${most}, not ${kind}`);
		this.#crossReleases();
		let entry = this.entry(text);
		const texts = (this.#builtTexts[kind] ??= new Map());
		const known = texts.get(entry);
		if (known !== undefined && this.#live(known)) return known;
		const target = this.#refs.alloc(2);
		if (!this.#bytes.has(chunkOf(entry, this.format))) entry = this.entry(text);
		target.data[target.word] = (kind * 2 ** lengthBits + whole) >>> 0;
		target.data[target.word + 1] = entry;
		this.#countEntry(target.chunk, entry);
		const built: BuiltText = { at: addressOf(target.chunk, target.word, this.format), text, data: target.data };
		texts.set(entry, built);
		(this.#textRefAt[target.chunk] ??= new Map()).set(built.at, { kind, entry, built });
		return built;
	}

	refuseOtherLanguage(literal: LeafLiteral): void {
		const from = literal[HANDLE]?.current;
		const own = this.#handle.current;
		if (from !== undefined && !sameLanguage(from, own)) throw new Error(`a ${own.language.name} built record takes only ${own.language.name} leaves, not a ${from.language.name} one of kind ${literal.$type}`);
	}

	/** The built text of `leaf`, of kind `kind`, interned at its first placement: a leaf placed before keeps its own. */
	placeTextRef(leaf: object, kind: number, text: BuiltText): BuiltText {
		this.#crossReleases();
		if (text.at !== 0 && this.#live(text)) return text;
		const placed = this.textRef(kind, this.textOfBuilt(text));
		(leaf as { $textRef: BuiltText }).$textRef = placed;
		return placed;
	}

	#live(text: BuiltText): boolean {
		const held = this.#textRefChunks[chunkOf(text.at, this.format)];
		return held !== undefined && held.refs === text.data && held.refs.length !== 0;
	}

	/** The built text of the TextRef at `at`, a builder's or native's: its address, its text, and its chunk's words. */
	textRefAt(at: number): BuiltText {
		const chunk = chunkOf(at, this.format);
		const known = this.#textRefAt[chunk]?.get(at);
		if (known !== undefined && this.#live(known.built)) return known.built;
		const refs = this.textRefs(at);
		if (refs === undefined) throw new Error(`a built cell names no TextRef at ${at}`);
		const fields = decodeTextRef(refs, wordOf(at, this.format), this.format);
		const built: BuiltText = { at, text: this.#textOfFields(fields, at), data: refs };
		(this.#textRefAt[chunk] ??= new Map()).set(at, { kind: fields.kind, entry: fields.entry, built });
		return built;
	}

	/** The text of the built text `text`. */
	textOfBuilt(text: BuiltText): string {
		return text.text;
	}

	/** The words of the TextRef chunk `address` lies in, a read's, native's or a builder's; `undefined` for a chunk of any other kind. */
	textRefs(address: number): ChunkWords | undefined {
		const chunk = chunkOf(address, this.format);
		if (chunk === 0 || this.#words.has(chunk)) return undefined;
		const held = this.#textRefChunks[chunk];
		if (held !== undefined) {
			if (held.refs.length === 0) throw new Error(releasedRecord(address));
			return held.refs;
		}
		if (this.#bytes.has(chunk) || this.#parsedChunk(chunk) !== undefined) return undefined;
		return this.#textRefChunks[chunk]?.refs;
	}

	/** The kind, the source entry and the byte span of it that the TextRef at `textRef`, a read's slice, names. */
	textRefSlice(textRef: number): { readonly kind: number; readonly entry: number; readonly span: ByteSpan } {
		const { refs } = this.#textRefChunk(chunkOf(textRef, this.format), textRef);
		const { kind, entry, offset, length } = decodeTextRef(refs, wordOf(textRef, this.format), this.format);
		if (length === undefined) throw new Error(`the TextRef at ${textRef} names a whole entry, which is no span of a read's source`);
		return { kind, entry, span: { start: offset, end: offset + length } };
	}

	/** Whether the cell at `word` and `item` of the read's record at `holder` names the record's own node, as its side record says. */
	namesOwnNode(holder: number, word: number, item: number): boolean {
		const site = this.#ownSite(holder);
		return site !== undefined && site[0] === word && site[1] === item;
	}

	/** The site of the cell that names the read's record at `holder`'s own node, as its side record says; `undefined` when no cell names it. */
	#ownSite(holder: number): CellSite | undefined {
		return this.#ownSiteUnder(sideUnderRows(this, this.#sideWordOf(holder)));
	}

	#ownSiteUnder(side: number): CellSite | undefined {
		return side === 0 ? undefined : decodeSideAtSite(this.words(side, 1), wordOf(side, this.format), this.format);
	}

	/**
	 * The TextRef of the node a read left at `site` of its record at `holder`, or with no site at the site its record's own node's cell has, with one count for the cell at `word` and `item` of the drafted `record` that names it: of `kind`, the cell's own TextRef, or one of `kind` over its text when the cell's is of another kind (`#retypedTextRef`). Each side the node holds, the record's own for its own node, is kept on `record` for that site (`view`).
	 *
	 * @throws For an item past what a node's id names, a record named with no site that names no own node at one, and a site whose cell names no text.
	 */
	leafTextRef(record: BuiltDraft, word: number, item: number, holder: number, site: CellSite | undefined, kind: number): number {
		if (item >= 2 ** this.format.nodeId.itemBits) throw new Error(leafItemPastNames(item, this.format.nodeId));
		const facts = this.#leafHolderOf(holder);
		const { rows, own } = facts;
		const at = site ?? own;
		if (at === undefined) throw new Error(`the read's record at ${holder}, named at kind ${kind} and not its own, names no own node at a site`);
		const place = facts.place !== undefined && facts.place[0] === at[0] ? facts.place : (facts.place = this.#cellPlace(facts.kind, at[0]));
		const cell = this.#leafCellAt(facts, place, at[1]);
		if (cell?.form !== 'leaf') throw new Error(`the cell at word ${at[0]}, item ${at[1]} of the read's record at ${holder} names no text`);
		const text = cell.kind === kind ? cell.text : this.#retypedTextRef(cell.text, kind);
		const ownNode = own !== undefined && own[0] === at[0] && own[1] === at[1];
		if (ownNode && holder === record.copyOf) {
			this.holdText(text);
			return text;
		}
		const packed = packedSite(ownNode ? undefined : at, this.format.nodeId);
		const replaced = (facts.replaced ??= this.#replacedOf(this.#readUnder(holder, facts.under), holder));
		const header = ownNode ? this.words(holder, 1)[wordOf(holder, this.format)]! : undefined;
		for (const side of SITE_SIDE_NAMES) {
			const row = this.#writtenRow(replaced, holder, packed, side) ?? (ownNode ? rows?.[side] : this.#siteRowNear(facts, siteKey(at[0], at[1], side, this.format)!));
			this.#placeSide(record, word, item, side, this.#sideCells(row, header, side));
		}
		this.holdText(text);
		return text;
	}

	placeLeafSides(record: BuiltDraft, word: number, item: number, leaf: LeafSite): void {
		const [holder, from, at] = siteOf(leaf);
		const held = this.#sideWordOf(holder!);
		if (held === 0) return;
		for (const side of SITE_SIDE_NAMES) this.#placeSide(record, word, item, side, this.#sideCells(sideSiteRow(this, held, siteKey(from!, at!, side, this.format)!), undefined, side));
	}

	#placeSide(record: BuiltDraft, word: number, item: number, side: 'leading' | 'trailing', cells: ArrayLike<number> | undefined): void {
		if (cells !== undefined && cells.length > 0) (record.placedSides ??= []).push({ key: siteKey(word, item, side, this.format)!, cells: Array.from(cells) });
	}

	#sideCells(row: number | undefined, header: number | undefined, side: TriviaSideName): ArrayLike<number> | undefined {
		if (row !== undefined) return this.#rowCells(row);
		const gaps = header === undefined ? NO_WORDS : headerGapKinds(header, this.format, side);
		return gaps.length === 0 ? undefined : gaps.map((gap) => unitCell(gap, this.format));
	}

	placingLeaves<T>(place: () => T): T {
		this.#placing++;
		try {
			return place();
		} finally {
			if (--this.#placing === 0) this.#leafHolder = undefined;
		}
	}

	#leafHolderOf(holder: number): LeafHolder {
		const known = this.#leafHolder;
		if (known !== undefined && known.holder === holder) return known;
		const sideWord = this.#sideWordOf(holder);
		const rows = sideRowsHead(this, sideWord);
		const under = rows?.next ?? sideWord;
		const facts: LeafHolder = { holder, rows, under, own: this.#ownSiteUnder(under), kind: this.kindAt(holder), replaced: undefined, place: undefined, near: -1, list: undefined };
		if (this.#placing > 0) this.#leafHolder = facts;
		return facts;
	}

	#leafCellAt(facts: LeafHolder, place: CellPlace, item: number): RecordCell | undefined {
		const [word, run] = place;
		if (!run) return this.#cellAt(facts.holder, place, item);
		let list = facts.list;
		if (list === undefined || list.word !== word) {
			const { run: at, len } = decodeListCell(this, this.words(facts.holder, word + 1)[wordOf(facts.holder, this.format) + word]!);
			list = facts.list = { word, len, words: len === 0 ? EMPTY_ROW : this.words(at, len), start: len === 0 ? 0 : wordOf(at, this.format) };
		}
		return item < list.len ? decodeCell(this, list.words[list.start + item]!) : undefined;
	}

	#siteRowNear(facts: LeafHolder, key: number): number | undefined {
		const rows = facts.rows;
		if (rows === undefined) return undefined;
		const at = siteIndexIn(rows, key, this.format, facts.near);
		if (at < 0) return undefined;
		facts.near = at;
		return rows.table[rows.at + at * this.format.sideRows.siteWords + 1];
	}

	/** A TextRef of `kind` over what the TextRef at `textRef` names, written beside the builders' TextRefs: its words, its head's kind replaced. Its TextRef chunk counts the string chunk of its entry once (`#countEntry`). */
	#retypedTextRef(textRef: number, kind: number): number {
		const { lengthBits } = this.format.textRef;
		const most = 2 ** (32 - lengthBits) - 1;
		if (checkedKindId(kind) > most) throw new RangeError(`a TextRef's head holds a kind up to ${most}, not ${kind}`);
		const { refs } = this.#textRefChunk(chunkOf(textRef, this.format), textRef);
		const word = wordOf(textRef, this.format);
		const length = textRefWords(refs[word]!, this.format);
		const target = this.#refs.alloc(length);
		for (let n = 1; n < length; n++) target.data[target.word + n] = refs[word + n]!;
		target.data[target.word] = (kind * 2 ** lengthBits + (refs[word]! & (2 ** lengthBits - 1))) >>> 0;
		this.#countEntry(target.chunk, refs[word + 1]!);
		return addressOf(target.chunk, target.word, this.format);
	}

	/** The TextRef chunk `chunk` holds one count of the string chunk the entry at `entry` lies in, taken at its first TextRef naming one there. */
	#countEntry(chunk: number, entry: number): void {
		const strings = chunkOf(entry, this.format);
		const counted = (this.#counted[chunk] ??= new Set());
		if (counted.has(strings)) return;
		counted.add(strings);
		this.holdText(entry);
	}

	/** The chunk `at` lies in, `length` words from `at` of it written. */
	words(at: number, length: number): ChunkWords {
		return this.#chunk(at, length);
	}

	/** The entries of the row whose list cell is `cell`, as their wires (`#entriesOf`). */
	#rowEntries(cell: number): WireNode[] {
		return this.#entriesOf(this.#rowCells(cell));
	}

	/** The entries a side holds as `cells`, as their wires: a layout member its kind id, a comment record or `ERROR` its kind and address, a TextRef its kind and text. */
	#entriesOf(cells: ArrayLike<number>): WireNode[] {
		const entries: WireNode[] = [];
		for (let n = 0; n < cells.length; n++) {
			const entry = decodeCell(this, cells[n]!);
			if (entry.form === 'unit' && entry.kind !== BLANK_KIND_ID) entries.push(entry.kind);
			else if (entry.form === 'child') entries.push({ $type: entry.kind, $record: entry.at } as WireNode);
			else if (entry.form === 'leaf') entries.push({ $type: entry.kind, $text: this.textOf(entry.text) } as WireNode);
			else if (entry.form === 'text') entries.push({ $type: BLANK_KIND_ID, $text: this.textOf(entry.text) } as WireNode);
			else throw new Error(`a side's row holds a ${entry.form} cell, which no write gives a side`);
		}
		return entries;
	}

	/** Replaces `side` of the node the key `at` names (`keyName`) with `entries`. A built record keeps a side of gap kinds alone as its header's codes for the side where they fit, and any other side whole as its row (`#uncodedRow`). A node a parse left keeps them as the row of an entry of its read's list of replaced ranges (`#writeReplaced`). */
	writeSide(at: number, side: TriviaSideName, entries: readonly WireNode[], read: ReadIdentity | undefined, holder?: object): void {
		const { node, site } = keyName(at, this.format.nodeId);
		if (site !== 0 || this.parsed(node)) return this.#writeReplaced(at, node, site, side, entries, read, holder);
		const row = this.#placedRow(this.#sideWordOf(at), site, side);
		const kept = this.#keptEntries(entries, this.#heldOrPlaced(row));
		if (side === 'inner') this.#keepFlanks(at, row, kept.map((entry) => entry.cell));
		this.#setRow(at, side, this.#uncodedRow(at, side, kept));
		this.#placeEntries(kept, holder, this.#sideStep(at, side));
	}

	/** `side` of the node a parse left that `key` names, the record at `node` or its cell at the packed `site`, replaced with `entries`: an entry of its read's list of replaced ranges whose row holds them whole, at the byte the side starts at in the source (`#sideOffset`), in place of the entry it held for the side. A list one count holds that held one is written over, its row too where it can be (`#placeRowOver`), and a row it no longer names given back; any other list is written anew, holding each row it keeps once more, and the old one given back. A cell's inner side is refused unless empty, and so is the inner side of a node that is not empty. */
	#writeReplaced(key: number, node: number, site: number, side: TriviaSideName, entries: readonly WireNode[], read: ReadIdentity | undefined, holder: object | undefined): void {
		if (side === 'inner' && site !== 0) {
			if (entries.length > 0) throw new Error(NO_INSIDE);
			return;
		}
		if (side === 'inner' && !this.tree.isEmpty!(node, read)) throw new Error(NOT_EMPTY);
		this.#leafHolder = undefined;
		this.#sidesReplaced = true;
		const offset = this.#sideOffset(key, node, site, side, read);
		const directory = this.readOf(node);
		const start = wordOf(directory, this.format);
		const list = this.#chunk(directory, 2)[start + 1]!;
		const code = this.format.sideCodes[side];
		const ranges = this.#replacedOf(directory);
		const at = ranges.findIndex((range) => range.node === node && range.site === site && range.side === code);
		const old = ranges[at];
		const entered = this.#keptEntries(entries, this.#heldOrPlaced(this.#placedRow(this.#sideWordOf(node), site, side), old?.row));
		this.#placeEntries(entered, holder, this.#sideStep(key, side));
		const cells = entered.map((entry) => entry.cell);
		const kept = ranges.filter((_, n) => n !== at);
		const inPlace = old !== undefined && this.#countOf(list >>> 2) === 1;
		if (!inPlace) for (const range of kept) if (range.row !== 0) this.hold(range.row >>> 2);
		const row = this.#placeRowOver(inPlace ? old.row : undefined, cells);
		const words = this.#replacedWords([...kept, { node, site, side: code, offset, row }]);
		if (inPlace) {
			this.#chunk(list >>> 2, words.length).set(words, wordOf(list >>> 2, this.format));
			if (old.row !== 0 && old.row !== row) this.drop(old.row >>> 2, this.format.held.run);
			return;
		}
		this.#chunk(directory, 2)[start + 1] = builtCell(this.push(words, 1));
		if (list !== 0) this.drop(list >>> 2, this.format.held.replaced);
	}

	/** Where `side` of the node a parse left that `key` names starts in its source: a trailing side where the node ends; a leading or inner side where the first record its parse placed there starts, else where the node starts. */
	#sideOffset(key: number, node: number, site: number, side: TriviaSideName, read: ReadIdentity | undefined): number {
		const span = site === 0 ? this.#parsedSpan(node) : this.#siteSpan(key, node, site, read);
		if (side === 'trailing') return span.end;
		const placed = this.#placedRow(this.#sideWordOf(node), site, side);
		const first = placed === undefined || placed === 0 ? undefined : this.#rowEntries(placed).find((entry) => (entry as { readonly $record?: number }).$record !== undefined);
		return first === undefined ? span.start : this.#parsedSpan((first as { readonly $record: number }).$record).start;
	}

	#parsedSpan(at: number): ByteSpan {
		return (coordinateOf(parsedPosition(this.tree, at)) as unknown as { readonly $span: ByteSpan }).$span;
	}

	/** The bytes of the node at the packed `site` of the record a parse left at `node`: a leaf's from its cell, a unit's, which its cell keeps no span of, from the source (`unitSpan`). */
	#siteSpan(key: number, node: number, site: number, read: ReadIdentity | undefined): ByteSpan {
		const [word, item] = unpackedSite(site, this.format.nodeId);
		const cell = this.#cellAt(node, this.#cellPlace(this.kindAt(node), word), item);
		if (cell?.form === 'unit') return this.#unitSpan(key, read);
		if (cell?.form === 'leaf') return this.textRefSlice(cell.text).span;
		throw new Error(`the site at word ${word}, item ${item} of the record at ${node} names no leaf or unit`);
	}

	/** `ranges` as the words of a list of replaced ranges: its length, then each entry's record, its packed site above its side's code, its offset and its row, by offset, then record, then site, then side. */
	#replacedWords(ranges: ReplacedRange[]): number[] {
		const shift = 2 ** this.format.sideReplaced.siteShift;
		ranges.sort((a, b) => a.offset - b.offset || a.node - b.node || a.site - b.site || a.side - b.side);
		return [ranges.length, ...ranges.flatMap((range) => [range.node, range.site * shift + range.side, range.offset, range.row])];
	}

	/** Replaces `side` of the built leaf at the site `holder`, `word` and `item` name with `entries`, the site's row holding them anew. */
	writeLeafSide(holder: number, word: number, item: number, side: TriviaSideName, entries: readonly WireNode[], leaf?: object): void {
		if (holder === 0) throw new Error(RECORD_ZERO);
		if (side === 'inner') {
			if (entries.length > 0) throw new Error(NO_INSIDE);
			return;
		}
		if (this.parsed(holder)) throw new Error(READ_SIDE);
		const key = siteKey(word, item, side, this.format)!;
		const kept = this.#keptEntries(entries, this.#heldOrPlaced(sideSiteRow(this, this.#sideWordOf(holder), key)));
		this.#setRow(holder, key, kept.map((entry) => entry.cell));
		this.#placeEntries(kept, leaf, sideStep(key));
	}

	/** Gives the units the built record at `at` holds the sides `units` gives, in place of every unit side it had. For a record a read left, each side `units` gives is written as a read node's side is, and every other side of its units stays. */
	writeUnitSides(at: number, units: readonly UnitSidesWire[], read: ReadIdentity | undefined, holder?: object): void {
		const kind = this.kindAt(at);
		const placed = units.map((unit) => ({ unit, ...this.#slotSite(kind, unit.slot, unit.item) }));
		if (this.parsed(at)) {
			for (const { unit, word, item } of placed) {
				const key = coordinateIndex({ $node: at, $site: [word, item] } as unknown as NodeCoordinate, this.format.nodeId);
				for (const side of TRIVIA_SIDES) {
					const entries = unit[side];
					if (entries !== undefined) this.writeSide(key, side, entries, read, holder);
				}
			}
			return;
		}
		for (const { unit } of placed) if (unit.inner !== undefined && unit.inner.length > 0) throw new Error(NO_INSIDE);
		const sides = placed.flatMap(({ unit, word, item }) =>
			SITE_SIDE_NAMES.flatMap((side) => {
				const entries = unit[side];
				return entries === undefined ? [] : [{ key: siteKey(word, item, side, this.format)!, entries }];
			})
		);
		this.#writeSites(at, this.#keptSites(sides, this.#sideWordOf(at), holder), (key) => this.#siteHoldsUnit(at, kind, key));
	}

	/** `sides`, each the entries of one site's side, kept as a side keeps them (`#keptEntries`), each as its key and its row's cells; an entry refused gives back every count taken before it. */
	#keptSites(sides: readonly { readonly key: number; readonly entries: readonly WireNode[] }[], sideWord: number, holder: object | undefined): { readonly key: number; readonly cells: readonly number[] }[] {
		const kept: { readonly key: number; readonly entries: readonly KeptEntry[] }[] = [];
		try {
			for (const { key, entries } of sides) kept.push({ key, entries: this.#keptEntries(entries, this.#heldOrPlaced(sideSiteRow(this, sideWord, key))) });
		} catch (error) {
			for (let n = kept.length - 1; n >= 0; n--) for (let m = kept[n]!.entries.length - 1; m >= 0; m--) this.#giveBackKept(kept[n]!.entries[m]!);
			throw error;
		}
		for (const { key, entries } of kept) this.#placeEntries(entries, holder, sideStep(key));
		return kept.map(({ key, entries }) => ({ key, cells: entries.map((entry) => entry.cell) }));
	}

	/** The built record at `at` holds `written`, each the row of the site its key names, in place of each site row `replaces` names: each row written over the old one at the same site when one count holds the record's side record (`#placeRowOver`), and the side record of rows written over (`#writeOver`). */
	#writeSites(at: number, written: readonly { readonly key: number; readonly cells: readonly number[] }[], replaces: (key: number) => boolean): void {
		const side = this.#sideWordOf(at);
		const old = decodeSideRows(this, side);
		const rows = editableRows(old);
		const replaced = new Map(old === undefined ? [] : old.sites.filter(([key]) => replaces(key)));
		rows.sites = rows.sites.filter(([key]) => !replaced.has(key));
		const exclusive = old !== undefined && this.#countOf(side) === 1;
		for (const { key, cells } of written) {
			const was = exclusive ? replaced.get(key) : undefined;
			setRowAt(rows, key, this.#placeRowOver(was, cells));
		}
		this.#writeOver(at, side, old, rows);
	}

	/** `entries` as the side holds them: a layout member as its unit, a kind with text as a whole TextRef, which holds its TextRef chunk once more, and a record as `record` keeps it, by default as the side's own (`#placedRecord`). Refuses any other entry, and a node named by no record a read left, before it takes any count; an entry refused while it takes them (a record already released, a kind no TextRef's head holds) gives back every count taken before it. */
	#keptEntries(entries: readonly WireNode[], record: (entry: KeptRecord, copies: RecordCopy[]) => KeptEntry = this.#placedRecord): KeptEntry[] {
		const forms = entries.map((entry) => keptForm(entry, this));
		const kept: KeptEntry[] = [];
		const copies: RecordCopy[] = [];
		try {
			for (const form of forms) kept.push(form.form === 'record' ? record(form, copies) : form.form === 'layout' ? { cell: unitCell(form.kind, this.format), layout: form.kind, counted: false } : { cell: this.#textCell(form.kind, form.text), counted: true });
			this.#fillCopies(copies);
		} catch (error) {
			for (let n = kept.length - 1; n >= 0; n--) this.#giveBackKept(kept[n]!);
			throw error;
		}
		return kept;
	}

	readonly #placedRecord = ({ at, node }: KeptRecord, copies: RecordCopy[]): KeptEntry => {
		if (node !== undefined && this.#take(node)) return { cell: builtCell(at), counted: true, taken: node };
		this.refuseReleased(at);
		return { cell: this.#cellCopy(builtCell(at), copies), counted: true, claimed: node !== undefined && this.#placedHere(node) ? node : undefined };
	};

	#heldOrPlaced(row: number | undefined, written = 0): (entry: KeptRecord, copies: RecordCopy[]) => KeptEntry {
		if ((row === undefined || row === 0) && written === 0) return this.#placedRecord;
		const held = new Set([row ?? 0, written].flatMap((each) => Array.from(this.#rowCells(each), (cell) => cell >>> 2)));
		return (entry, copies) => (held.delete(entry.at) ? this.#heldRecord(entry) : this.#placedRecord(entry, copies));
	}

	#placeEntries(kept: readonly KeptEntry[], holder: object | undefined, step: number): void {
		for (const [item, { cell, taken, claimed }] of kept.entries()) {
			if (taken === undefined && claimed === undefined) continue;
			const link = this.sideLink(holder === undefined ? null : linkUnder(holder, this), cell >>> 2) ?? OUTSIDE_ARENA.link!;
			const word = link === OUTSIDE_ARENA.link ? NO_STEP : step;
			if (taken !== undefined) this.#placeAt(taken, link, word, item);
			else this.#claim(claimed!, this.#placeOf(cell >>> 2, link, word, item));
		}
	}

	readonly #heldRecord = ({ at }: KeptRecord): KeptEntry => {
		this.hold(at);
		return { cell: builtCell(at), counted: true };
	};

	#textCell(kind: number, text: string): number {
		const { at } = this.textRef(kind, text);
		this.holdText(at);
		return builtCell(at);
	}

	#cellCopy(cell: number, copies: RecordCopy[], keeps = false): number {
		const held = decodeCell(this, cell);
		if (held.form === 'absent' || held.form === 'unit') return cell;
		const edges = cell & 3;
		if (held.form === 'child') {
			const { kind, at } = held;
			if (kind === ERROR_KIND_ID || this.writtenPlaces(kind) === undefined) return this.#textCell(kind, this.#sourceTextOf(at)) + edges;
			const read = this.parsed(at);
			if (!read || keepsSource(this.engine().trivia, kind)) {
				if (keeps) {
					this.hold(at);
					return cell;
				}
				if (read) return this.#ownCell(cell, false);
			}
			const record = this.#place(this.#widthOf(kind), 1);
			record.data[record.base] = this.header(kind);
			copies.push({ record, from: at, kind });
			return builtCell(record.at, edges);
		}
		const { kind, length } = this.#textRefFields(held.text);
		if (length !== undefined) return this.#textCell(kind, this.textOf(held.text)) + edges;
		this.holdText(held.text);
		return cell;
	}

	#rowCopy(cells: ArrayLike<number>, copies: RecordCopy[], keeps = false): number {
		if (cells.length === 0) return 0;
		const run = this.run(cells.length);
		for (let n = 0; n < cells.length; n++) run.data[run.base + 1 + n] = this.#cellCopy(cells[n]!, copies, keeps);
		return builtCell(run.at);
	}

	#copyRows(rows: EditableRows, copies: RecordCopy[], keeps = false): void {
		for (const side of TRIVIA_SIDES) if (rows[side] !== undefined) rows[side] = this.#rowCopy(this.#rowCells(rows[side]), copies, keeps);
		rows.sites = rows.sites.map(([key, row]) => [key, this.#rowCopy(this.#rowCells(row), copies, keeps)] as const);
	}

	#fillCopies(copies: RecordCopy[]): void {
		for (let copy = copies.pop(); copy !== undefined; copy = copies.pop()) {
			const { record, from, kind } = copy;
			this.#copyCells(record, from, kind, (cell, run) => (run ? this.#rowCopy(this.#rowCells(cell), copies) : this.#cellCopy(cell, copies)));
			const side = this.#builtSideOf(from);
			record.data[record.base + 1] = this.#sideOf({ ...side, sides: undefined, flanks: undefined });
			const { layout, rows } = this.#sidesAt(from);
			this.#copyRows(rows, copies);
			this.#placeSides(record, layout, rows);
		}
	}

	#placeSides({ data, base, at }: BuiltPlace, layout: number, rows: EditableRows): void {
		data[base] = (data[base]! | layout) >>> 0;
		this.#writeOver(at, data[base + 1]!, undefined, rows);
	}

	#giveBackKept(entry: KeptEntry): void {
		if (entry.taken !== undefined) this.#untake(entry.taken.$at);
		else if (entry.counted) this.dropCell(entry.cell, false);
	}

	/** `use`'s answer, given `sides` kept as a side keeps its entries (`#keptEntries`), each side as its entries' cells, or `null` for no sides: a record a handle names is held once more rather than taken from its handle, and every count the cells hold is given back once `use` returns. */
	withKeptSides<T>(sides: TriviaSides<WireNode> | undefined, use: (cells: TriviaSides<number> | null) => T): T {
		if (sides === undefined) return use(null);
		const counted: number[] = [];
		const keep = (entries: readonly WireNode[]): number[] =>
			this.#keptEntries(entries, this.#heldRecord).map((entry) => {
				if (entry.counted) counted.push(entry.cell);
				return entry.cell;
			});
		try {
			return use(mapTriviaEntries(sides, keep));
		} finally {
			for (const cell of counted) this.dropCell(cell, false);
		}
	}

	/** `kept`, written to `side` of the record at `at`, as the cells of the side's row; `undefined` where the record's header keeps the whole side as its codes for it (`headerGapCodes`). A side that is a row leaves the header no codes. */
	#uncodedRow(at: number, side: TriviaSideName, kept: readonly KeptEntry[]): number[] | undefined {
		const codes = headerGapCodes(kept.map((entry) => entry.layout), this.format, side);
		const words = this.#chunk(at, 1);
		const start = wordOf(at, this.format);
		words[start] = ((words[start]! & ~this.#layoutBits[side]) | (codes ?? 0)) >>> 0;
		return codes === undefined ? kept.map((entry) => entry.cell) : undefined;
	}

	/** The record at `holder` holds `cells` as the row of `slot`, its own side's or the site's whose key it is, or none, its old row written over where one count holds it (`#placeRowOver`) and its side record of rows written over (`#writeOver`). */
	#setRow(holder: number, slot: TriviaSideName | number, cells: readonly number[] | undefined): void {
		const side = this.#sideWordOf(holder);
		const old = decodeSideRows(this, side);
		const was = old !== undefined && this.#countOf(side) === 1 ? rowAt(old, slot) : undefined;
		const rows = editableRows(old);
		setRowAt(rows, slot, cells === undefined ? undefined : this.#placeRowOver(was, cells));
		this.#writeOver(holder, side, old, rows);
	}

	/** The row of `cells` as a run, written over the run the list cell `old` names when one count holds it and it holds at least as many items, the counts its items held given back; else placed anew, held once. The empty row is 0. */
	#placeRowOver(old: number | undefined, cells: readonly number[]): number {
		if (old !== undefined && old !== 0 && cells.length > 0) {
			const at = old >>> 2;
			const start = wordOf(at, this.format);
			const len = this.words(at, 1)[start]!;
			if (this.#countOf(at) === 1 && len >= cells.length) {
				const run = this.#chunk(at, len + 1);
				for (let n = 1; n <= len; n++) this.dropCell(run[start + n]!, false);
				run[start] = cells.length;
				run.set(cells, start + 1);
				return old;
			}
		}
		if (cells.length === 0) return 0;
		const run = this.run(cells.length);
		run.data.set(cells, run.base + 1);
		return builtCell(run.at);
	}

	/** The record at `at`, whose side word names `side` with the rows `old`, holds `rows`, each row new to it placed and held once. A side record of rows names the one it was written over. One held only by `at`, of the same fields, is written in place and the rows it no longer names dropped. One held only by `at`, of other fields, is written anew: the rows it keeps and the one under it move to the new one with their counts, the rows it no longer names are dropped, and its row cells are blanked and its `next` cleared, so its release frees only its own words and does not move the release count (`releaseCount`), whatever drops cross to native before it. Any other is written anew, holding once more each row it keeps and the one under it, and `at`'s count of the old given back. */
	#writeOver(at: number, side: number, old: SideRows | undefined, rows: EditableRows): void {
		rows.next = old === undefined ? side : old.next;
		if (old === undefined) {
			if (holdsRows(rows)) this.#setSideWord(at, this.push(this.#rowWords(rows), 1));
			return;
		}
		if (!holdsRows(rows)) {
			if (rows.next !== 0) this.hold(rows.next);
			this.#setSideWord(at, rows.next);
			this.drop(side, this.format.held.side);
			return;
		}
		const words = this.#rowWords(rows);
		const was = rowCells(old);
		const now = rowCells(rows);
		const sameFields = words.length === this.#rowWords(old).length && old.sites.length === rows.sites.length && old.sites.every(([key], n) => rows.sites[n]![0] === key) && TRIVIA_SIDES.every((name) => (old[name] === undefined) === (rows[name] === undefined));
		const heldOnce = this.#countOf(side) === 1;
		if (sameFields && heldOnce) {
			this.#chunk(side, words.length).set(words, wordOf(side, this.format));
			for (let n = 0; n < was.length; n++) if (was[n] !== now[n] && was[n] !== 0) this.drop(was[n]! >>> 2, this.format.held.run);
			return;
		}
		if (heldOnce) {
			this.#setSideWord(at, this.push(words, 1));
			const kept = new Set(now);
			for (const cell of was) if (cell !== 0 && !kept.has(cell)) this.drop(cell >>> 2, this.format.held.run);
			const blank = (cell: number | undefined): number | undefined => (cell === undefined ? undefined : 0);
			const blanked = this.#rowWords({ next: 0, leading: blank(old.leading), trailing: blank(old.trailing), inner: blank(old.inner), sites: old.sites.map(([key]) => [key, 0] as const) });
			this.#chunk(side, blanked.length).set(blanked, wordOf(side, this.format));
			this.drop(side, this.format.held.side, false);
			return;
		}
		const held = new Set(was);
		for (const cell of now) if (cell !== 0 && held.has(cell)) this.hold(cell >>> 2);
		if (rows.next !== 0) this.hold(rows.next);
		this.#setSideWord(at, this.push(words, 1));
		this.drop(side, this.format.held.side);
	}

	/** The words of a side record of rows: its mask, then `next`, its own sides' rows and its sites, a count then each key and row, where present. */
	#rowWords(rows: SideRows): number[] {
		const fields = this.format.sideRows;
		const words = [0];
		let mask = 0;
		if (rows.next !== 0) {
			mask |= fields.next;
			words.push(rows.next);
		}
		for (const [bit, row] of [
			[fields.leading, rows.leading],
			[fields.trailing, rows.trailing],
			[fields.inner, rows.inner]
		] as const) {
			if (row === undefined) continue;
			mask |= bit;
			words.push(row);
		}
		if (rows.sites.length > 0) {
			mask |= fields.sites;
			words.push(rows.sites.length);
			for (const [key, cell] of rows.sites) words.push(key, cell);
		}
		words[0] = mask;
		return words;
	}

	#sideWordOf(at: number): number {
		return this.words(at, 2)[wordOf(at, this.format) + 1]!;
	}

	#setSideWord(at: number, side: number): void {
		this.#chunk(at, 2)[wordOf(at, this.format) + 1] = side;
	}

	#countOf(at: number): number {
		const { counts, index } = this.#countAt(at);
		return counts[index]! & this.format.countSaturated;
	}

	/** The site a record of `kind` holds item `item` of `slot` at: a cell's word and the item; a flag's word and bit, for its one item. */
	#slotSite(kind: number, slot: string, item: number): { readonly word: number; readonly item: number } {
		const place = this.placesOf(kind).find((row): row is CellPlace | FlagPlace => (isCellPlace(row) || isFlagPlace(row)) && row[2] === slot);
		if (place === undefined) throw new Error(`a record writer does not write slot ${slot}, which a record of kind ${kind} has no cell or flag for`);
		return isFlagPlace(place) ? { word: place[0], item: place[1] } : { word: place[0], item };
	}

	/** The place of the slot a record of `kind` holds the site `word`, `item` of, the slot's key and its item there: a cell's at its word, the item kept; a flag's at its word and bit, its item 0. */
	#sitePlace(kind: number, word: number, item: number): { readonly place: CellPlace | FlagPlace; readonly slot: string; readonly item: number } {
		const place = this.placesOf(kind).find((row): row is CellPlace | FlagPlace => (isCellPlace(row) && row[0] === word) || (isFlagPlace(row) && row[0] === word && row[1] === item));
		if (place === undefined) throw new Error(`a kind ${kind} record holds no cell or flag at word ${word}, item ${item}, so a site there names no unit`);
		return { place, slot: place[2], item: isFlagPlace(place) ? 0 : item };
	}

	/** Whether the site key `key` of the built record at `at`, of `kind`, names a unit's cell or a set flag. */
	#siteHoldsUnit(at: number, kind: number, key: number): boolean {
		const { word, item } = siteOfKey(key, this.format);
		const { place, item: held } = this.#sitePlace(kind, word, item);
		return this.#holdsUnit(at, place, held);
	}

	/** `side` of the node `key` names (`keyName`), as its wires: for a node a read left, the row its read's list of replaced ranges holds for the side, else what its record holds, each record its read left for a node that renders as its source named by that node (`#parsePlaced`); for a built record, what it holds, `undefined` for none. What a record holds is the row its record's rows hold, else, for a side of its own, the gap kinds its header keeps (`#sideCells`). */
	readSide(key: number, side: TriviaSideName): WireNode[] | undefined {
		const { node, site } = keyName(key, this.format.nodeId);
		if (site !== 0 && side === 'inner') return [];
		if (!this.parsed(node)) return this.#heldSide(node, site, side, undefined);
		const read = this.readOf(node);
		const replaced = this.#replacedOf(read);
		return this.#heldSide(node, site, side, this.#writtenRow(replaced, node, site, side), (entry) => this.#parsePlaced(read, entry, replaced)) ?? [];
	}

	#writtenRow(replaced: readonly ReplacedRange[], node: number, site: number, side: TriviaSideName): number | undefined {
		const code = this.format.sideCodes[side];
		return replaced.find((entry) => entry.node === node && entry.site === site && entry.side === code)?.row;
	}

	/** What the record at `node` holds for `side` of its own node or of the node at the packed `site` (`#sideCells`), each entry through `place` when given; `row` in place of the row its record's rows hold; `undefined` when it holds nothing for the side. */
	#heldSide(node: number, site: number, side: TriviaSideName, row: number | undefined, place?: (entry: WireNode) => WireNode): WireNode[] | undefined {
		const words = this.words(node, 2);
		const start = wordOf(node, this.format);
		const cells = this.#sideCells(row ?? this.#placedRow(words[start + 1]!, site, side), site === 0 ? words[start]! : undefined, side);
		if (cells === undefined) return undefined;
		const entries = this.#entriesOf(cells);
		return place === undefined ? entries : entries.map(place);
	}

	#rowCells(cell: number): ChunkWords {
		if (cell === 0) return EMPTY_ROW;
		const { run, len } = decodeListCell(this, cell);
		const start = wordOf(run, this.format);
		return len === 0 ? EMPTY_ROW : this.words(run, len).subarray(start, start + len);
	}

	/** The sides of the units the record `key` names holds (`keyName`), by slot and item, as their wires: each of its site rows (`#siteRows`) whose cell is a unit's; none for a node a site names. */
	readUnitSides(key: number): UnitSidesWire[] {
		const { node, site } = keyName(key, this.format.nodeId);
		if (site !== 0) return [];
		const own = this.#sitesOf(node);
		const rows = this.parsed(node) ? this.#siteRows(own, this.#replacedOf(this.readOf(node), node)) : own;
		if (rows.length === 0) return [];
		const kind = this.kindAt(node);
		const units: { slot: string; item: number; leading?: WireNode[]; trailing?: WireNode[] }[] = [];
		let last: { readonly word: number; readonly item: number } | undefined;
		for (const [key, cell] of rows) {
			const { word, item, side } = siteOfKey(key, this.format);
			const { place, slot, item: held } = this.#sitePlace(kind, word, item);
			if (!this.#holdsUnit(node, place, held)) continue;
			if (last?.word !== word || last.item !== item) units.push({ slot, item: held });
			last = { word, item };
			units[units.length - 1]![side] = cell === 0 ? [] : this.#rowEntries(cell);
		}
		return units;
	}

	/** The row the side record of rows `sideWord` names holds for `side` of the record's own node, or of the node at the packed `site`. */
	#placedRow(sideWord: number, site: number, side: TriviaSideName): number | undefined {
		if (site === 0) return decodeSideRows(this, sideWord)?.[side];
		const [word, item] = unpackedSite(site, this.format.nodeId);
		return sideSiteRow(this, sideWord, siteKey(word, item, side, this.format)!);
	}

	/** The entries of the list of replaced ranges of the read whose own side record is at `read`, with `node` those of the node kept in the record there: each the record its node is kept in, its site packed (`keyName`), its side's code and its row's list cell. */
	#replacedOf(read: number, node?: number): ReplacedRange[] {
		const head = this.words(read, 2);
		const start = wordOf(read, this.format);
		if ((head[start]! & this.format.sideReplaced.bit) === 0) return [];
		const { run, len } = decodeListCell(this, head[start + 1]!);
		if (len === 0) return [];
		const { entryWords, sideBits, slot, siteShift } = this.format.sideReplaced;
		const words = this.words(run, len * entryWords);
		const first = wordOf(run, this.format);
		const ranges: ReplacedRange[] = [];
		for (let at = first; at < first + len * entryWords; at += entryWords) {
			const holder = words[at]!;
			if (node !== undefined && holder !== node) continue;
			const key = words[at + 1]!;
			if ((key & slot) !== 0) throw new Error(`a replaced range at ${run} names a slot, which no write gives a read's list`);
			ranges.push({ node: holder, site: key >>> siteShift, side: key & ((1 << sideBits) - 1), offset: words[at + 2]!, row: words[at + 3]! });
		}
		return ranges;
	}

	/** `entry` of a side of a node of the read whose own side record is at `read`, as its parse placed it: a record that read left for a node that renders as its source, no entry of `replaced` replacing its inner side, as that node's coordinate, an `ERROR` as its kind and source text; any other entry as it is. */
	#parsePlaced(read: number, entry: WireNode, replaced: readonly ReplacedRange[]): WireNode {
		const at = typeof entry === 'object' && entry !== null ? (entry as { readonly $record?: number }).$record : undefined;
		if (at === undefined || !this.parsed(at) || this.readOf(at) !== read) return entry;
		if (replaced.some((range) => range.node === at && range.site === 0 && range.side === this.format.sideCodes.inner)) return entry;
		const coordinate = coordinateOf(parsedPosition(this.tree, at)) as unknown as { readonly $span: ByteSpan; readonly $type: number };
		if (coordinate.$type === ERROR_KIND_ID) return { $type: ERROR_KIND_ID, $text: this.readText(at, coordinate.$span) } as WireNode;
		return { $node: at, $span: coordinate.$span, $type: coordinate.$type } as WireNode;
	}

	/** The cell `place` names in the record at `at`, at `item` of a list; none past the list's items. */
	#cellAt(at: number, place: CellPlace, item: number): RecordCell | undefined {
		const [word, run] = place;
		const cell = this.words(at, word + 1)[wordOf(at, this.format) + word]!;
		if (!run) return item === 0 ? decodeCell(this, cell) : undefined;
		const list = decodeListCell(this, cell);
		if (item >= list.len) return undefined;
		return decodeCell(this, this.words(list.run, list.len)[wordOf(list.run, this.format) + item]!);
	}

	/** Whether a read wrote the record at `at`, as against a builder. */
	parsed(at: number): boolean {
		return this.#parsedWords(chunkOf(at, this.format)) !== undefined;
	}

	#parsedWords(chunk: number): WritableWords | undefined {
		const read = this.#parsedChunk(chunk);
		return read instanceof Uint8Array ? undefined : read;
	}

	#parsedSources(chunk: number): Uint8Array | undefined {
		const read = this.#parsedChunk(chunk);
		return read instanceof Uint8Array ? read : undefined;
	}

	#sweepIfFreed(chunk: number): void {
		const held = this.#parsedChunks[chunk];
		if (held !== undefined && held.length === 0 && held !== RELEASED_WORDS && held !== RELEASED_BYTES) this.#sweep([chunk]);
	}

	#parsedChunk(chunk: number): WritableWords | Uint8Array | undefined {
		const held = this.#parsedChunks[chunk];
		if (held !== undefined && held.length !== 0) return held;
		if (chunk === 0 || this.#words.has(chunk) || this.#bytes.has(chunk)) return undefined;
		const read = this.#read(chunk);
		if (read === undefined) return held;
		this.#sweepIfFreed(chunk);
		this.#words.vacate(chunk);
		this.#bytes.vacate(chunk);
		if (holdsTextRefs(read)) {
			this.#keepTextRefs(chunk, read);
			return undefined;
		}
		if (!('data' in read)) return (this.#parsedChunks[chunk] = read.meta);
		this.#tables[chunk] = { ...countViews(read.meta, read.data.length), ranked: 0 };
		this.#allocations[chunk] = read.allocation;
		return (this.#parsedChunks[chunk] = read.data);
	}

	#chunk(at: number, length: number): WritableWords {
		const chunk = chunkOf(at, this.format);
		const read = this.#parsedWords(chunk);
		if (read === undefined && this.#words.released(chunk)) throw new Error(releasedRecord(at));
		if (read !== undefined) {
			if (read.length === 0) throw new Error(releasedRecord(at));
			if (wordOf(at, this.format) + length > read.length) throw new Error(`a read's record runs past its chunk (address ${at}, ${length} words)`);
			return read;
		}
		if (!this.#words.holds(chunk, wordOf(at, this.format), length)) {
			throw new Error(`a built record read runs past its arena's words (address ${at}, ${length} words)`);
		}
		return this.#words.chunks[chunk]!;
	}

	/** Whether chunk `chunk` holds records, as against leaf entries. */
	holdsRecords(chunk: number): boolean {
		return this.#words.has(chunk) || this.#parsedWords(chunk) !== undefined;
	}

	chunks(): ArenaChunks {
		return { words: this.#words.chunks.map((chunk, n) => chunk.subarray(0, this.#words.written(n))) };
	}

	#view(at: number, kind: number, words: WritableWords, cache: RecordHandle['$cache'], link: Link | null, word: number, item: number): object {
		const position: RecordPosition & Pick<RecordHandle, '$words' | '$cache'> = { $type: kind, $tree: this.tree, $at: at, $_layout: undefined, $words: words, $cache: cache, $link: link, $cellWord: word, $item: item };
		return keepExemplar(this.#exemplars, this.#wrap(position, this.tree) as object);
	}

	/** The handle of the drafted `record`. Each built leaf it holds is placed at its site there, and each side of a read's leaf it names by its TextRef is held at that leaf's site there, each record it names held once more. With `word`, the handle reads `child`, what its builder stored at that word, as the slot there. */
	view(record: BuiltDraft, word?: number, child?: unknown): object {
		const kind = headerKind(record.data[record.base]!, this.format);
		if (record.copyOf !== undefined || record.placedSides !== undefined) this.#writeCarried(record, kind);
		if (record.copyOf !== undefined && !record.keeps) this.#ownChildren(record, kind);
		const cache = word === undefined || !this.#standsAt(child, record, word) ? undefined : { $link: null, [RELEASE_COUNT]: this.#releaseCount, [word]: child };
		const view = this.#view(record.at, kind, record.data, cache, record.start ?? this.#unread, OWN_LINK, -1);
		if (record.claim !== undefined) record.claim.made = view;
		return view;
	}

	#ownChildren(record: BuiltDraft, kind: number): void {
		const { data, base, holds } = record;
		const { held } = this.format;
		const patched = record.patched ?? NO_WORDS;
		const at: number[] = [];
		const cells: number[] = [];
		for (const place of this.placesOf(kind)) {
			if (!isCellPlace(place) || patched.includes(place[0])) continue;
			const [word, run] = place;
			const cell = data[base + word]!;
			if (!this.#namesRecords(cell) || (holds && this.#isBuilt(cell))) continue;
			at.push(base + word);
			cells.push(cell, run ? held.run : held.record);
		}
		if (at.length === 0) return;
		const own = this.#ownCells(cells);
		for (let n = 0; n < at.length; n++) {
			data[at[n]!] = own[COPIED_AT + n * 2]!;
			this.dropCell(cells[n * 2]!, cells[n * 2 + 1] === held.run);
		}
	}

	#standsAt(child: unknown, record: BuiltDraft, word: number): boolean {
		if (typeof child !== 'object' || child === null) return true;
		const { $link: link, $cellWord: at } = child as Routed;
		if (record.start === undefined || link == null) return false;
		return at === OWN_LINK ? link.link === record.start && link.word === word : link === record.start && at === word;
	}

	/**
	 * The handle of the built leaf of `kind` whose entry is at `at`, at its site in the record at `holder`.
	 *
	 * @throws For a kind no builder writes leaves of.
	 */
	leafAt(kind: number, at: number, holder: number, word: number, item: number, words: ChunkWords, link: Link | null): object {
		const maker = this.#views.leaves[kind];
		if (maker === undefined) throw new Error(`no builder writes leaves of kind ${kind}, so the arena has no leaf handle for one`);
		return keepExemplar(this.#exemplars, maker(this.tree, this.textRefAt(at), packSite(holder, word, item), words, this.#releaseCount, link));
	}

	textNode(entry: { readonly $type: number; readonly $text: string }): object {
		if (this.#views.leaves[entry.$type] !== undefined) return leafLiteral(entry.$type, entry.$text, this.#handle);
		const read = asReadOutput({ ...entry });
		holdParsedTree(read, this.token);
		return this.#wrap(read, this.tree) as object;
	}

	/** The entries a write gave `side` of the built leaf at the site `holder`, `word`, `item`, from its holder's sites; `undefined` for none. */
	leafSide(holder: number, word: number, item: number, side: TriviaSideName, link: Link | null): unknown[] | undefined {
		const key = siteKey(word, item, side, this.format);
		const cell = key === undefined ? undefined : this.#sitesOf(holder).find(([site]) => site === key)?.[1];
		return cell === undefined ? undefined : readEntries(this.tree, this.#rowEntries(cell), { link, step: sideStep(key!) });
	}

	#linkFrom(holder: object | undefined): Link | null {
		if (holder === undefined) throw new Error(NO_VIEW);
		return linkUnder(holder, this);
	}

	#sideStep(key: number, side: TriviaSideName): number {
		const { site } = keyName(key, this.format.nodeId);
		if (site === 0) return sideStep(this.format.sideCodes[side]);
		const [word, item] = unpackedSite(site, this.format.nodeId);
		return sideStep(siteKey(word, item, side, this.format) ?? this.format.sideCodes[side]);
	}

	#writeCarried(record: BuiltDraft, kind: number): void {
		const copies: RecordCopy[] = [];
		const { layout, rows } = record.copyOf === undefined ? { layout: 0, rows: editableRows(undefined) } : this.#carriedSides(record, record.copyOf, kind);
		this.#copyRows(rows, copies, record.keeps);
		for (const { key, cells } of record.placedSides ?? []) setRowAt(rows, key, this.#rowCopy(cells, copies));
		this.#placeSides(record, layout, rows);
		this.#fillCopies(copies);
	}

	#carriedSides(record: BuiltDraft, from: number, kind: number): RecordSides {
		const sides = this.#asGiven(from, () => this.#sidesAt(from));
		const patched = record.patched ?? NO_WORDS;
		if (sides.rows.sites.length > 0) sides.rows.sites = this.#carriedSites(from, record.at, kind, sides.rows.sites, (word) => patched.includes(word), record.origins);
		return sides;
	}

	#holdRows(rows: EditableRows): void {
		for (const cell of rowCells(rows)) if (cell !== 0) this.hold(cell >>> 2);
	}

	#sidesAt(at: number): RecordSides {
		const words = this.words(at, 2);
		const start = wordOf(at, this.format);
		const rows = editableRows(decodeSideRows(this, words[start + 1]!));
		rows.next = 0;
		const bits = this.#layoutBits;
		let layout = (words[start]! & (bits.leading | bits.trailing)) >>> 0;
		const replaced = this.#sidesReplaced && this.parsed(at) ? this.#replacedOf(this.readOf(at), at) : [];
		if (replaced.length === 0) return { layout, rows };
		rows.sites = this.#siteRows(rows.sites, replaced);
		for (const side of TRIVIA_SIDES) {
			const row = this.#writtenRow(replaced, at, 0, side);
			if (row === undefined) continue;
			rows[side] = row;
			layout = (layout & ~bits[side]) >>> 0;
		}
		return { layout, rows };
	}

	#carriedSites(from: number, to: number, kind: number, sites: EditableRows['sites'], moves: (word: number) => boolean, origins?: ReadonlyMap<number, number>): EditableRows['sites'] {
		const kept: (readonly [key: number, cell: number])[] = [];
		const moved = new Map<number, (readonly [key: number, cell: number])[]>();
		const places = this.placesOf(kind);
		for (const site of sites) {
			const { word, item } = siteOfKey(site[0], this.format);
			const flag = places.find((place): place is FlagPlace => isFlagPlace(place) && place[0] === word && place[1] === item);
			if (flag === undefined && moves(word)) {
				const rows = moved.get(word);
				if (rows === undefined) moved.set(word, [site]);
				else rows.push(site);
			} else if (flag === undefined || this.#holdsUnit(to, flag, item)) kept.push(site);
		}
		if (moved.size === 0) return kept;
		for (const [word, rows] of moved) kept.push(...this.#realignedSites(from, to, this.#cellPlace(kind, word), rows, origins));
		return kept.sort(([a], [b]) => a - b);
	}

	#realignedSites(from: number, to: number, place: CellPlace, sites: EditableRows['sites'], origins: ReadonlyMap<number, number> | undefined): EditableRows['sites'] {
		const held = this.#itemsAt(from, place);
		if (!sites.some(([key]) => isUnitItem(held[siteOfKey(key, this.format).item]))) return [];
		const own = (item: RecordCell): number | undefined => {
			const at = heldBy(item);
			return at === undefined ? undefined : (origins?.get(at) ?? at);
		};
		const source = (item: RecordCell): number | undefined => (item.form === 'child' ? this.rebuiltFrom(own(item)!) : undefined) ?? own(item);
		const places = unitPlaces(this.#itemsAt(to, place), held, { own, source });
		return sites.flatMap(([key, cell]) => {
			const { word, item, side } = siteOfKey(key, this.format);
			const at = places.get(item);
			return at === undefined ? [] : [[siteKey(word, at, side, this.format)!, cell] as const];
		});
	}

	#itemsAt(at: number, [word, run]: CellPlace): readonly (RecordCell | number)[] {
		const cell = this.words(at, word + 1)[wordOf(at, this.format) + word]!;
		return Array.from(run ? this.#rowCells(cell) : [cell], (held) => {
			const item = decodeCell(this, held);
			return item.form === 'unit' ? item.kind : item;
		});
	}

	takeOver(record: BuiltDraft, word: number, replaced: number): void {
		const held = decodeCell(this, replaced);
		const placed = decodeCell(this, record.data[record.base + word]!);
		if (held.form !== 'child' || placed.form !== 'child' || placed.kind !== held.kind || placed.at === held.at || this.parsed(placed.at) || !standsForReplaced(this.engine().trivia, held.kind)) return;
		const { kind } = held;
		const own = this.#builtSideOf(placed.at);
		const from = this.#builtSideOf(held.at);
		const given = this.#sidesAt(held.at);
		if (own.sides !== undefined || (from.sides === undefined && from.slots === undefined && given.layout === 0 && !holdsRows(given.rows))) return;
		const at = this.#countOf(placed.at) === 1 ? placed.at : this.#givenCopy(record, word, placed.at, kind);
		const { rows, layout: ownLayout } = this.#sidesAt(at);
		const bits = this.#layoutBits;
		const leafHoldsThem = this.#holdsLeafOf(held.at, at, kind, rows.sites);
		const gained = editableRows(undefined);
		let layout = ownLayout;
		for (const side of TRIVIA_SIDES) {
			if (leafHoldsThem || rows[side] !== undefined || (ownLayout & bits[side]) !== 0) continue;
			gained[side] = given.rows[side];
			layout = (layout | (given.layout & bits[side])) >>> 0;
		}
		gained.sites = this.#carriedSites(held.at, at, kind, given.rows.sites, () => true).filter(([key]) => rowAt(rows, key) === undefined);
		const copies: RecordCopy[] = [];
		const side = this.#sideOf({ ...own, sides: from.sides, slots: own.slots ?? from.slots });
		this.#copyRows(gained, copies);
		this.#holdRows(rows);
		for (const name of TRIVIA_SIDES) rows[name] ??= gained[name];
		for (const [key, row] of gained.sites) setRowAt(rows, key, row);
		const data = this.#chunk(at, 2);
		const base = wordOf(at, this.format);
		this.#overwritten.set(at, { header: data[base]!, side: data[base + 1]! });
		data[base + 1] = side;
		this.#placeSides({ data, base, at, words: 2 }, layout, rows);
		this.#fillCopies(copies);
	}

	#givenCopy(record: BuiltDraft, word: number, from: number, kind: number): number {
		const { data, base, at } = this.#copyOf(from, kind);
		const side = this.#builtSideOf(from);
		const { rows, layout } = this.#sidesAt(from);
		const copies: RecordCopy[] = [];
		data[base + 1] = this.#sideOf(side);
		this.#copyRows(rows, copies);
		this.#placeSides({ data, base, at, words: 2 }, layout, rows);
		this.#fillCopies(copies);
		record.data[record.base + word] = builtCell(at);
		const { counts, index } = this.#countAt(at);
		counts[index] = counts[index]! & ~this.format.countOwned;
		this.drop(from, this.format.held.record);
		return at;
	}

	#holdsLeafOf(read: number, at: number, kind: number, sites: EditableRows['sites']): boolean {
		const own = this.#ownSite(read);
		if (own === undefined || sites.length === 0) return false;
		const leaf = this.#cellAt(read, this.#cellPlace(kind, own[0]), own[1]);
		if (leaf?.form !== 'leaf') return false;
		const text = this.#textRefFields(leaf.text);
		return sites.some(([key]) => {
			const { word, item } = siteOfKey(key, this.format);
			const cell = this.#cellAt(at, this.#cellPlace(kind, word), item);
			if (cell?.form !== 'leaf') return false;
			const placed = this.#textRefFields(cell.text);
			return placed.entry === text.entry && placed.offset === text.offset && placed.length === text.length;
		});
	}

	#textRefFields(textRef: number): TextRefFields {
		return decodeTextRef(this.textRefs(textRef)!, wordOf(textRef, this.format), this.format);
	}

	#mintedHere(at: number): boolean {
		for (let n = this.#scopeStart; n < this.#mintedCount; n++) {
			const first = this.#minted[n]!;
			if (!this.#current(first, this.#mintedWords[n]!)) continue;
			const [opened, since] = [this.#allocationOf(at), this.#allocationOf(first)];
			return opened === since ? at >= first : opened > since;
		}
		return false;
	}

	memberAt(kind: number, word: number, text: string): string {
		const [, , storageKey] = this.#cellPlace(kind, word);
		return memberIn(this.#handle.querySlots[kind], storageKey, text);
	}

	setListOptions(record: BuiltDraft, delimiter: number | undefined, separator: number | undefined): void {
		const at = record.base + 1;
		const before = record.data[at]!;
		const side = before === 0 ? NO_BUILT_SIDE : decodeBuiltSide(this.words(before, 1), wordOf(before, this.format), this.format);
		if (side.delimiter === delimiter && side.separator === separator) return;
		record.data[at] = this.#sideOf({ ...side, delimiter, separator });
		if (before !== 0) this.drop(before, this.format.held.side);
	}

	/** The rows of the sites of a record a read left, by key in key order: `own`, those its record holds, with the row each range of `replaced`, the ranges of its read's list that name the record, holds for a site in place of its own. */
	#siteRows(own: readonly (readonly [key: number, cell: number])[], replaced: readonly ReplacedRange[]): (readonly [key: number, cell: number])[] {
		const sites = new Map(own);
		for (const entry of replaced) {
			if (entry.site === 0) continue;
			const [word, item] = unpackedSite(entry.site, this.format.nodeId);
			sites.set(siteKey(word, item, entry.side === this.format.sideCodes.trailing ? 'trailing' : 'leading', this.format)!, entry.row);
		}
		return [...sites].sort(([a], [b]) => a - b);
	}

	/** The sites the record at `at` holds rows for, by key in key order: none when its side record holds no rows. */
	#sitesOf(at: number): readonly (readonly [key: number, cell: number])[] {
		return decodeSideRows(this, this.words(at, 2)[wordOf(at, this.format) + 1]!)?.sites ?? [];
	}

	/** The place row of the cell a record of `kind` holds at the stamped word `word`. */
	#cellPlace(kind: number, word: number): CellPlace {
		const place = this.placesOf(kind).find((row): row is CellPlace => isCellPlace(row) && row[0] === word);
		if (place === undefined) throw new Error(`a kind ${kind} record holds no cell at word ${word}, so a site there names no unit`);
		return place;
	}

	/** Whether the cell `place` names in the record at `at`, at `item` of a list, is a unit's; for a flag's place, whether its bit is set. */
	#holdsUnit(at: number, place: CellPlace | FlagPlace, item: number): boolean {
		if (isFlagPlace(place)) return ((this.words(at, place[0] + 1)[wordOf(at, this.format) + place[0]]! >>> place[1]) & 1) === 1;
		return this.#cellAt(at, place, item)?.form === 'unit';
	}

	/** The handle of the compound record at `at`, reached by the step `word`, `item` from the holder whose link is `link`. */
	node(at: number, link: Link | null = null, word = NO_STEP, item = -1): object {
		return this.parsed(at) ? this.#readView(at, undefined, link, word, item) : this.#view(at, this.kindAt(at), this.#chunk(at, 2), undefined, link, word, item);
	}

	linkOf(holder: RecordPosition): Link | null {
		const { $link: link = null, $cellWord: word = NO_STEP, $item: item = -1, $at: at } = holder;
		if (link === null) return null;
		return word === OWN_LINK ? this.#ownStart(holder, link as RouteRoot) : this.linkTo(link, word, item, at);
	}

	#ownStart(root: RecordPosition, start: RouteRoot): RouteRoot {
		if (start.at !== UNREAD) return start;
		return ((root as Placed).$link = startOf(root.$at, this.#allocationOf(root.$at), start.scope, BUILT_OWNER)) as RouteRoot;
	}

	linkTo(link: Link, word: number, item: number, at: number): Link {
		return { link, word, item, at, allocation: this.#allocationOf(at), read: link.read, root: link.root };
	}

	#allocationOf(at: number): number {
		this.#chunk(at, 1);
		return this.#allocations[chunkOf(at, this.format)]!;
	}

	#linkOfView(view: object): Link | null {
		resolveRoot(view);
		return (view as Routed).$link ?? (coordinateOf(view) as RoutedCoordinate | undefined)?.[LINK] ?? null;
	}

	readOfView(node: object): ReadIdentity | undefined {
		const link = this.#linkOfView(node);
		if (link === null) throw new Error(UNROUTED_VIEW);
		refuseExpiredLink(link);
		return typeof link.read === 'string' ? undefined : link.read;
	}

	rootOfView(view: object): RouteRoot | undefined {
		const link = this.#linkOfView(view);
		if (link === null) return undefined;
		return link.at === UNREAD ? this.#ownStart(view as RecordPosition, link as RouteRoot) : heldRootOf(link);
	}

	refuseStaleRoute(view: object): void {
		this.routeTo(view);
	}

	routeTo(view: object): OwnerRoute {
		if (!isLive(this.#handle.current)) throw new Error(DISPOSED_ENGINE);
		this.#crossReleases();
		if (!isRecordPosition(view)) return this.#leafRoute(view);
		resolveRoot(view);
		if (view.$link == null) throw new Error(UNROUTED_VIEW);
		refuseExpiredLink(view.$link);
		const { $at: at, $type: kind, $link: link, $cellWord: word = NO_STEP, $item: item = -1 } = view;
		this.refuseReleasedRead(at, (view as RecordHandle).$words);
		this.#refuseOtherKind(at, kind);
		if (word !== OWN_LINK) return this.#routeUp(link, [this.#stepTo(at, link, word, item)]);
		const start = this.#ownStart(view, link as RouteRoot);
		if (start.at !== at) throw new Error(start.root === start ? noRoot(at) : noStep(at));
		return this.#routeUp(start, []);
	}

	#leafRoute(view: object): OwnerRoute {
		const { $type: kind } = view as { readonly $type: number };
		const built = isLeafHandle(view) ? view : undefined;
		const named = coordinateOf(view) as (RoutedCoordinate & NodeCoordinate & { readonly $site?: CellSite }) | undefined;
		const link = built?.$link ?? named?.[LINK] ?? null;
		if (link === null) throw new Error(UNROUTED_VIEW);
		refuseExpiredLink(link);
		this.#refuseOtherHolder(link);
		const site = built === undefined ? (named?.$site ?? this.#ownSite(link.at)) : built.$site === undefined ? undefined : siteOf(built.$site).slice(1);
		if (site === undefined) this.#refuseOtherKind(link.at, kind);
		else {
			const cell = this.#cellAt(link.at, this.#cellPlace(this.kindAt(link.at), site[0]!), site[1]!);
			const holds = cell?.form === 'leaf' && cell.kind === kind && (built === undefined ? isSameSpan(this.textRefSlice(cell.text).span, named!.$span) : cell.text === built.$textRef.at);
			if (!holds) throw new Error(noLongerHolds(link.at, `the leaf of kind ${kind}`));
		}
		return this.#routeUp(link, site === undefined ? [] : [this.#stepsAt(link.at, site[0]!, site[1]!)]);
	}

	#routeUp(from: Link, steps: (readonly RouteStep[])[]): OwnerRoute {
		let link = from;
		for (; link.link !== null; link = link.link) steps.push(this.#stepTo(link.at, link.link, link.word, link.item));
		const start = heldRootOf(link);
		if (typeof start.read !== 'string' && this.#roots.get(start.at) !== start) throw new Error(noRoot(start.at));
		return { start, steps: steps.reverse().flat() };
	}

	#stepTo(at: number, holder: Link, word: number, item: number): readonly RouteStep[] {
		if (word === NO_STEP) throw new Error(noStep(at));
		this.#refuseOtherHolder(holder);
		if (this.#recordAtStep(holder.at, word, item) !== at) throw new Error(noLongerHolds(holder.at, `the record at ${at}`));
		return this.#stepsAt(holder.at, word, item);
	}

	#stepsAt(holder: number, word: number, item: number): readonly RouteStep[] {
		if (word >= 0) return [{ key: this.#cellPlace(this.kindAt(holder), word)[2], item }];
		const { site, side } = sideOfStep(word, this.format);
		const entry: RouteStep = { key: side, item };
		if (site === undefined) return [entry];
		const { slot, item: unit } = this.#sitePlace(this.kindAt(holder), ...site);
		return [{ key: slot, item: unit }, entry];
	}

	rootOf({ start }: OwnerRoute): object {
		return this.#viewOf(start.at, start, OWN_LINK);
	}

	replaceRoot({ start }: OwnerRoute, made: RecordHandle): void {
		const { at } = start;
		const next = this.#ownStart(made, made.$link as RouteRoot);
		this.#replaceStart(start, next);
		noteChange(next);
		if (start.layout !== undefined) start.layout.at = undefined;
		this.#takeOverScope(at, made.$at);
		this.release(at);
		this.#releaseCount++;
		this.#leafHolder = undefined;
	}

	updating<T>({ start }: OwnerRoute, build: () => T): T {
		const unread = this.#unread;
		if (unread.scope !== start.scope) this.#unread = unreadIn(start.scope);
		this.#updated = start;
		try {
			return this.scope(build);
		} finally {
			this.#unread = unread;
			this.#updated = undefined;
		}
	}

	editing<T>(receiver: object, build: () => T): T {
		if (this.#receiver !== undefined || this.#updated !== undefined) return this.scope(build);
		this.#receiver = receiver;
		try {
			return this.call(build);
		} finally {
			this.#receiver = undefined;
		}
	}

	rewriting<T>(node: object, build: () => T, repeated = false): T {
		const outer = { rewritten: this.#rewritten, repeated: this.#repeated };
		this.#rewritten = node;
		this.#repeated = repeated;
		try {
			return build();
		} finally {
			this.#rewritten = outer.rewritten;
			this.#repeated = outer.repeated;
		}
	}

	#isGiven(node: object): boolean {
		if (this.#updated === undefined) return false;
		const link = this.#linkOfView(node);
		return link !== null && heldRootOf(link) === this.#updated;
	}

	#isReceiver(root: RecordHandle): boolean {
		if (this.#receiver === undefined) return false;
		if (this.#receiver === root) return true;
		const link = this.#linkOfView(this.#receiver);
		return link !== null && link.at !== UNREAD && heldRootOf(link) === root.$link;
	}

	#settleShared(from: number): void {
		if (this.#sharedAt.length === from) return;
		this.#crossReleases();
		for (const at of this.#sharedAt.splice(from).reverse()) {
			for (const place of this.placesOf(this.kindAt(at))) {
				if (!isCellPlace(place)) continue;
				const [word, run] = place;
				const [words, cellAt] = this.#cellOf(at, word, -1);
				const cell = words[cellAt]!;
				if (!this.#isBuilt(cell) || this.#countOf(cell >>> 2) === 1) continue;
				words[cellAt] = this.#ownCell(cell, run);
				this.dropCell(cell, run);
				this.#releaseCount++;
			}
		}
	}

	#namesRecords(cell: number): boolean {
		const at = cell >>> 2;
		return chunkOf(at, this.format) !== 0 && this.textRefs(at) === undefined;
	}

	#isBuilt(cell: number): boolean {
		return this.#words.has(chunkOf(cell >>> 2, this.format));
	}

	#takeOverScope(from: number, to: number): void {
		for (const { kept } of this.#commits) if (kept.delete(from)) kept.add(to);
		const last = this.#mintedCount - 1;
		const made = this.#minted.lastIndexOf(to, last);
		if (made < 0) return;
		const words = this.#mintedWords[made]!;
		const held = this.#minted.lastIndexOf(from, last);
		if (held >= 0 && this.#current(from, this.#mintedWords[held]!)) {
			this.#minted[held] = to;
			this.#mintedWords[held] = words;
		}
		this.#minted[made] = this.#minted[last]!;
		this.#mintedWords[made] = this.#mintedWords[last];
		this.#forgetMinted(last);
	}

	#refuseOtherHolder(link: Link): void {
		if (this.#allocationOf(link.at) !== link.allocation) throw new Error(releasedRecord(link.at));
		this.refuseReleasedRead(link.at, this.#chunk(link.at, 1));
	}

	#refuseOtherKind(at: number, kind: number): void {
		if (this.kindAt(at) !== kind) throw new Error(`the record at ${at} is no longer of kind ${kind}`);
	}

	#recordAtStep(holder: number, word: number, item: number): number | undefined {
		if (word >= 0) {
			const cell = this.#cellAt(holder, this.#cellPlace(this.kindAt(holder), word), item);
			return cell?.form === 'child' ? cell.at : undefined;
		}
		const { site, side } = sideOfStep(word, this.format);
		const entry = this.readSide(coordinateIndex({ $node: holder, $site: site } as never, this.format.nodeId), side)?.[item];
		return typeof entry === 'object' ? ((entry as Partial<RecordEntry>).$record ?? (entry as { readonly $node?: number }).$node) : undefined;
	}

	sideLink(holder: Link | null, entry: number): Link | null {
		if (holder === null || typeof holder.read === 'string' || (this.parsed(entry) && this.readOf(entry) === holder.read[0])) return holder;
		const { link, word, item, at, allocation, root } = holder;
		return { link, word, item, at, allocation, read: OTHER_READ, root };
	}

	/** The text `span` covers in the source the read's record at `node` was read from, `known` that source's entry when its caller already has it. */
	readText(node: number, span: { readonly start: number; readonly end: number }, known?: number): string {
		this.liveWords(node);
		return this.spanText(this.sourceText(known ?? this.sourceOf(node), node), node, span);
	}

	liveWords(node: number): ChunkWords {
		const words = this.#parsedWords(chunkOf(node, this.format));
		if (words === undefined || words.length === 0) throw new Error(releasedRecord(node));
		return words;
	}

	sourceText(source: number, node: number): SourceText {
		const chunk = chunkOf(source, this.format);
		const known = this.#sourceTexts[chunk]?.get(source);
		if (known !== undefined) return known;
		this.#entryChunk(chunk, node);
		const text: SourceText = { at: source, raw: undefined, text: undefined, table: undefined, length: 0 };
		(this.#sourceTexts[chunk] ??= new Map()).set(source, text);
		return text;
	}

	spanText(source: SourceText, node: number, span: { readonly start: number; readonly end: number }): string {
		let { start, end } = span;
		let text = source.text;
		let table: ByteIndexTable | null;
		const native = source.native;
		if (text == null && native !== undefined && native.file.text === undefined) {
			if (!(0 <= start && start <= end && end <= source.length))
				throw new Error(`${start}..${end} is not a span of the source of the record at ${node}`);
			let window = native.window;
			if (window === undefined || start < window.start || end > window.end) {
				this.#entryChunk(chunkOf(source.at, this.format), node);
				const limit = Math.min(source.length, start + Math.min(READ_AHEAD_BYTES, Math.floor(source.length / 4)));
				if (++native.reads <= EXACT_SPAN_READS || end >= limit) return this.#entryText(source.at, start, end);
				text = this.#entryText(source.at, start, end, limit);
				table = text.length === limit - start ? null : byteIndexTable(text);
				window = native.window = { start, end: start + text.length + (table?.deltas.at(-1) ?? 0), text, table };
			}
			start -= window.start;
			end -= window.start;
			text = window.text;
			table = window.table;
		} else {
			text ??= this.#wholeText(source, node);
			if (!(start <= end && end <= source.length))
				throw new Error(`${start}..${end} is not a span of the source of the record at ${node}`);
			table = source.table === undefined ? (source.table = byteIndexTable(text)) : source.table;
		}
		return detached(table === null ? text.slice(start, end) : text.slice(indexAt(table, start), indexAt(table, end)));
	}

	#wholeText(source: SourceText, node: number): string {
		const built = this.#entryChunk(chunkOf(source.at, this.format), node);
		const raw = source.raw ?? source.native?.file.text;
		const text = typeof raw === 'string' ? raw.toWellFormed() : this.#entryText(source.at);
		source.native = undefined;
		source.raw = null;
		source.text = text;
		if (built !== undefined) source.length = byteWord(built, wordOf(source.at, this.format));
		else if (typeof raw !== 'string') {
			const table = byteIndexTable(text);
			source.table = table;
			source.length = text.length + (table?.deltas.at(-1) ?? 0);
			return text;
		}
		source.table = source.length === text.length ? null : undefined;
		return text;
	}

	/** The text the TextRef at `textRef` names: its pool entry's whole text, or its slice of it, through the entry's `SourceText`. */
	textOf(textRef: number): string {
		const { refs } = this.#textRefChunk(chunkOf(textRef, this.format), textRef);
		return this.#textOfFields(decodeTextRef(refs, wordOf(textRef, this.format), this.format), textRef);
	}

	#textOfFields({ entry, offset, length }: TextRefFields, textRef: number): string {
		const source = this.sourceText(entry, textRef);
		if (length !== undefined) return this.spanText(source, textRef, { start: offset, end: offset + length });
		return source.text ?? this.#wholeText(source, textRef);
	}

	#textRefChunk(chunk: number, textRef: number): TextRefChunk {
		const held = this.#textRefChunks[chunk];
		if (held !== undefined && held.refs.length !== 0) return held;
		if (held !== undefined) throw new Error(releasedRecord(textRef));
		const read = chunk === 0 ? undefined : this.#read(chunk);
		if (read === undefined || !holdsTextRefs(read)) throw new Error(`chunk ${chunk} holds no TextRefs, so no TextRef starts at ${textRef}`);
		this.#sweepIfFreed(chunk);
		return this.#keepTextRefs(chunk, read);
	}

	/** The builder chunk `chunk` of entries, or undefined for a read's, refusing one the arena no longer holds. */
	#entryChunk(chunk: number, node: number): Uint8Array | undefined {
		const built = this.#bytes.has(chunk) ? this.#bytes.chunks[chunk] : undefined;
		const held = built ?? this.#parsedSources(chunk);
		if (held === undefined || held.length === 0) throw new Error(releasedRecord(node));
		return built;
	}

	/** The address of the source entry the read's record at `at` was read from, the one its span names, `words` the chunk that holds the record when its caller already has it. */
	sourceOf(at: number, words: ArrayLike<number> = this.words(at, 2)): number {
		return this.#sourceSpan(at, words).entry;
	}

	#sourceSpan(at: number, words: ArrayLike<number> = this.words(at, 2)): SideSpan {
		const side = sideUnderRows(this, words[wordOf(at, this.format) + 1]!);
		const span = side === 0 ? undefined : decodeSideSpan(this.words(side, 1), wordOf(side, this.format), this.format);
		if (span === undefined) throw new Error(`the record at ${at} holds no span, so no read wrote it`);
		return span;
	}

	#sourceTextOf(at: number): string {
		const { entry, span } = this.#sourceSpan(at);
		return this.spanText(this.sourceText(entry, at), at, span);
	}

	/** The address of the own side record of the read that left the record at `at`, which every record that read left names, `words` the chunk that holds the record when its caller already has it. */
	readOf(at: number, words: ArrayLike<number> = this.words(at, 2)): number {
		return this.#readUnder(at, sideUnderRows(this, words[wordOf(at, this.format) + 1]!));
	}

	#readUnder(at: number, side: number): number {
		const read = side === 0 ? undefined : decodeSideRead(this.words(side, 1), wordOf(side, this.format), this.format);
		if (read === undefined) throw new Error(`the record at ${at} names no read, so no read wrote it`);
		return read;
	}

	/** The node a read left that `name` names past a call: the handle of its record, or, for a node a cell of the record names, its read data, its kind, span and source taken from its TextRef when `name` carries one. */
	named(name: { readonly $node: number; readonly $site?: CellSite; readonly $span: { readonly start: number; readonly end: number }; readonly $type: number } | NamedLeaf, link: Link | null = null, word = NO_STEP, item = -1): unknown {
		if ('$textRef' in name) {
			const { kind, entry, span } = this.textRefSlice(name.$textRef);
			return parsedLeaf(this, name.$node, kind, span, name.$site, this.liveWords(name.$node), undefined, entry, link);
		}
		return name.$site === undefined ? this.node(name.$node, link, word, item) : parsedLeaf(this, name.$node, name.$type, name.$span, name.$site, this.liveWords(name.$node), undefined, undefined, link);
	}

	#readView(at: number, errors: readonly unknown[] | undefined, link: Link | null, word: number, item: number): object {
		const position = { ...parsedPosition(this.tree, at, link, word, item), $errors: errors };
		return keepExemplar(this.#exemplars, this.#wrap(position, this.tree) as object);
	}

	/** The root of `source`, parsed: a handle on the record its read left in this arena, with the source's error regions as `$errors`. No tree outlives the call. */
	parse(source: string | object, options?: ParseOptions, file?: { readonly text?: string }): object {
		const { root, errors, source: entry, length, read, allocation } = this.#parse(source, options);
		if (root === null) throw new Error("the source's root has no record, so the arena holds no node of it");
		const start = startOf(root, this.#allocationOf(root), this.#unread.scope, [read, allocation]);
		this.#roots.set(root, start);
		const sources = chunkOf(entry, this.format);
		this.#sweepIfFreed(sources);
		(this.#sourceTexts[sources] ??= new Map()).set(entry, {
			at: entry,
			native: file === undefined ? undefined : { reads: 0, file },
			raw: typeof source === 'string' ? source : undefined,
			text: undefined,
			table: undefined,
			length
		});
		if (this.#commits.length > 0) this.#recordMinted(root, this.#chunk(root, 1));
		const regions = Object.freeze(errors);
		if (regions.length > 0) this.#errors.set(entry, regions);
		const view = this.#readView(root, regions, start, OWN_LINK, -1);
		if ((view as { readonly $errors?: unknown }).$errors === undefined) Object.assign(view, { $errors: regions });
		if (!isRecordPosition(view)) this.#holdRootWithoutView(view, root);
		else start.layout = view.$_layout;
		return view;
	}

	#holdRootWithoutView(view: object, at: number): void {
		this.#rootsWithoutView.set(view, at);
		Object.defineProperty(view, Symbol.dispose, { configurable: true, value: () => this.releaseHandle(view) });
	}

	holdsRootWithoutView(node: object): boolean {
		return this.#rootsWithoutView.has(node);
	}

	/** The ERROR and MISSING regions of the source the node the key `node` names was parsed from, copies of a parsed node included: none for a source that parsed cleanly, nor once `read`, the source side record the node's route starts at, is freed. */
	errorsOf(node: number, read: ReadIdentity | undefined): readonly unknown[] {
		if (this.#errors.size === 0) return NO_ERRORS;
		if (read !== undefined && this.#allocations[chunkOf(read[0], this.format)] !== read[1]) return NO_ERRORS;
		return this.#errors.get(this.sourceOf(keyName(node, this.format.nodeId).node)) ?? NO_ERRORS;
	}

	#widthOf(kind: number): number {
		const words = this.#views.words[kind];
		if (words === undefined) throw new Error(`no builder writes records of kind ${kind}, so the arena has no width for one`);
		return words;
	}

	/** Whether the read's record at `at` is the root of its source. */
	isRoot(at: number): boolean {
		return this.#roots.has(at);
	}

}

export interface RecordEntry {
	readonly $type: number;
	readonly $record: number;
	readonly $handle?: RecordHandle;
}

export function isRecordEntry(entry: unknown): entry is RecordEntry {
	return typeof entry === 'object' && entry !== null && typeof (entry as Partial<RecordEntry>).$record === 'number';
}

type ParsedName = Parameters<Arena['named']>[0];

function isParsedName(entry: unknown): entry is ParsedName {
	return typeof entry === 'object' && entry !== null && typeof (entry as { readonly $node?: unknown }).$node === 'number';
}

function sideEntryNodes(entries: readonly WireNode[], table: object, route: SideRoute = OUTSIDE_ARENA): WireNode[] {
	const built = (table as Partial<TreeHandle>).arena;
	const node = (entry: WireNode, index: number): object | undefined =>
		isRecordEntry(entry)
			? recordEntryNode(entry, table, route, index)
			: built === undefined
				? undefined
				: isTextData(entry)
					? built.textNode(entry)
					: isParsedName(entry)
						? (built.named(entry, route.link, route.step, index) as object)
						: undefined;
	if (!entries.some((entry) => isRecordEntry(entry) || (built !== undefined && (isTextData(entry) || isParsedName(entry))))) return entries as WireNode[];
	return entries.map((entry, index) => node(entry, index) ?? entry);
}

export interface SideRoute {
	readonly link: Link | null;
	readonly step: number;
}

function sideStep(key: number): number {
	return -2 - key;
}

function sideOfStep(step: number, format: CellFormat): { readonly site: CellSite | undefined; readonly side: TriviaSideName } {
	const key = -2 - step;
	const { word, item, side } = siteOfKey(key, format);
	if (word !== 0) return { site: [word, item], side };
	const own = TRIVIA_SIDES.find((name) => format.sideCodes[name] === key);
	if (own === undefined) throw new Error(`a route's step ${step} names no side`);
	return { site: undefined, side: own };
}

type TextData = { readonly $type: number; readonly $text: string };

function isTextData(entry: unknown): entry is TextData {
	return typeof entry === 'object' && entry !== null && typeof (entry as Partial<TextData>).$type === 'number' && typeof (entry as Partial<TextData>).$text === 'string';
}

function readEntries(table: object, entries: readonly WireNode[], route: SideRoute): WireNode[] {
	for (const entry of entries) if (isCoordinate(entry) && !isParsedName(entry)) readCoordinate(table, entry);
	return sideEntryNodes(entries, table, route);
}

export function readOwnEntries(table: object, entries: readonly WireNode<ReadOutput>[], own: TreeToken): WireNode[] {
	const isCopy = nativeTreeOf(own).id !== own.treeId;
	for (const entry of entries) {
		if (isCoordinate(entry)) readCoordinate(table, entry, own);
		else if (typeof entry === 'object' && !isRecordEntry(entry)) {
			holdParsedTree(entry, own);
			if (isCopy) forEachReadObject(entry, (node) => nameInTree(coordinateOf(node), own));
		}
	}
	return sideEntryNodes(entries, table);
}

export function readCoordinate(table: object, coordinate: NodeCoordinate, own?: TreeToken): NodeCoordinate {
	const token = heldTree(table, decodeTree(coordinate.$treeHandle), own);
	if (token === undefined) return coordinate;
	nameInTree(coordinate, token);
	holdParsedCoordinate(coordinate, token);
	return coordinate;
}

function readUnits(table: object, units: readonly UnitSidesWire[], route: (unit: UnitSidesWire, side: TriviaSideName) => SideRoute): UnitSidesWire[] {
	return units.map((unit) => ({ ...unit, ...mapTriviaEntries(unit, (entries, side) => readEntries(table, entries, route(unit, side))) }));
}

export function readOwnUnits(table: object, units: readonly UnitSidesWire<ReadOutput>[], own: TreeToken): UnitSidesWire[] {
	return units.map((unit) => ({ ...unit, ...mapTriviaEntries(unit, (entries) => readOwnEntries(table, entries, own)) }));
}

function heldTree(table: object, treeId: number, own: TreeToken | undefined): TreeToken | undefined {
	if (own !== undefined && (own.treeId === treeId || nativeTreeOf(own).id === treeId)) return own;
	for (const trees of sideHolds.get(sidesIn(table))?.values() ?? []) {
		const token = trees.find((tree) => tree.treeId === treeId);
		if (token !== undefined) return token;
	}
	return undefined;
}

export function recordEntryNode(entry: RecordEntry, table: object, route: SideRoute = OUTSIDE_ARENA, index = -1): object {
	const arena = treeArena(table);
	if (arena === undefined) throw new Error(NO_RECORDS);
	return arena.node(entry.$record, arena.sideLink(route.link, entry.$record), route.step, index);
}

function recordRefOf(entry: unknown): ArenaRecordRef | undefined {
	const built = typeof entry === 'object' && entry !== null ? arenaRefOf(entry) : undefined;
	return built?.at === undefined ? undefined : built;
}

export interface SourceText {
	native?:
		| {
				readonly file: { readonly text?: string };
				reads: number;
				window?: { start: number; end: number; text: string; table: ByteIndexTable | null };
		  }
		| undefined;
	readonly at: number;
	raw: string | null | undefined;
	text: string | null | undefined;
	table: ByteIndexTable | null | undefined;
	length: number;
}

interface KeptEntry {
	readonly cell: number;
	readonly layout?: number;
	readonly counted: boolean;
	readonly taken?: RecordHandle;
	readonly claimed?: RecordHandle | undefined;
}

interface KeptRecord {
	readonly at: number;
	readonly node: RecordHandle | undefined;
}

type KeptForm = { readonly form: 'layout'; readonly kind: number } | ({ readonly form: 'record' } & KeptRecord) | { readonly form: 'text'; readonly kind: number; readonly text: string };

const NO_INSIDE = 'a record writer does not write an inner side on a node with no record, which has no inside';
const READ_SIDE = "a record writer does not write a side of a read's node, which its read's list of replaced ranges holds";
const NOT_EMPTY = 'a record writer does not write an inner side on a node that is not empty, whose trivia is its children\'s sides';
const RECORD_ZERO = 'record address 0 is not one a record writer writes';
const SITE_SIDE_NAMES = ['leading', 'trailing'] as const;

/** What a side holds for the wire `entry` (`Arena.#keptEntries`). */
function keptForm(entry: WireNode, arena: Arena): KeptForm {
	if (typeof entry === 'number') return { form: 'layout', kind: entry };
	const value = entry as { readonly $type?: unknown; readonly $record?: unknown; readonly $handle?: RecordHandle; readonly $node?: unknown; readonly $site?: unknown; readonly $text?: unknown };
	if (typeof value.$record === 'number') return { form: 'record', at: value.$record, node: value.$handle };
	if (typeof value.$node === 'number') {
		if (value.$site !== undefined || typeof value.$type !== 'number' || !arena.parsed(value.$node)) throw new Error('a record writer does not write a coordinate in a side naming no record a read left');
		return { form: 'record', at: value.$node, node: undefined };
	}
	if (typeof value.$type === 'number' && typeof value.$text === 'string') return { form: 'text', kind: value.$type, text: value.$text };
	throw new Error('a record writer does not write a trivia value written as no record, layout member or text');
}

interface MintedRange {
	readonly from: number;
	readonly to: number;
}

interface EditableRows {
	next: number;
	leading: number | undefined;
	trailing: number | undefined;
	inner: number | undefined;
	sites: (readonly [key: number, cell: number])[];
}

function editableRows(rows: SideRows | undefined): EditableRows {
	return rows === undefined ? { next: 0, leading: undefined, trailing: undefined, inner: undefined, sites: [] } : { ...rows, sites: [...rows.sites] };
}

function holdsRows(rows: SideRows): boolean {
	return rows.leading !== undefined || rows.trailing !== undefined || rows.inner !== undefined || rows.sites.length > 0;
}

/** Each row's list cell, its own sides' then its sites', empty rows among them. */
function rowCells(rows: SideRows): number[] {
	return [rows.leading, rows.trailing, rows.inner].filter((cell): cell is number => cell !== undefined).concat(rows.sites.map(([, cell]) => cell));
}

function rowAt(rows: SideRows, slot: TriviaSideName | number): number | undefined {
	if (typeof slot !== 'number') return rows[slot];
	const at = siteIndex(rows.sites, slot);
	return rows.sites[at]?.[0] === slot ? rows.sites[at]![1] : undefined;
}

/** The index of the first of `sites`, in key order, whose key is no less than `key`. */
function siteIndex(sites: readonly (readonly [key: number, cell: number])[], key: number): number {
	let low = 0;
	let high = sites.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (sites[middle]![0] < key) low = middle + 1;
		else high = middle;
	}
	return low;
}

/** `rows` holds `cell` as the row of `slot`, or none; sites stay in key order. */
function setRowAt(rows: EditableRows, slot: TriviaSideName | number, cell: number | undefined): void {
	if (typeof slot !== 'number') {
		rows[slot] = cell;
		return;
	}
	const last = rows.sites[rows.sites.length - 1];
	if (cell !== undefined && (last === undefined || last[0] < slot)) {
		rows.sites.push([slot, cell]);
		return;
	}
	const at = siteIndex(rows.sites, slot);
	const found = rows.sites[at]?.[0] === slot;
	if (cell === undefined) {
		if (found) rows.sites.splice(at, 1);
		return;
	}
	if (found) rows.sites[at] = [slot, cell];
	else rows.sites.splice(at, 0, [slot, cell]);
}

export function sideEntryOf(entry: object, arena: Arena | undefined, holder: EngineIdentity | undefined): RecordEntry | NodeCoordinate | undefined {
	refuseForeignEntry(entry, holder);
	if (arena === undefined && isArenaNode(entry)) throw new Error(NO_RECORDS);
	const built = recordRefOf(entry);
	if (built === undefined) return unreadRecordOf(entry, arena) ?? readCoordinateOf(entry);
	if (built.arena !== arena) throw new Error(OTHER_ENGINE_RECORD);
	built.arena.refuseReleased(built.at);
	return { $type: (entry as { readonly $type: number }).$type, $record: built.at, $handle: entry as RecordHandle };
}

function unreadRecordOf(entry: object, arena: Arena | undefined): RecordEntry | undefined {
	const at = coordinateOf(entry) as { readonly $node?: number; readonly $site?: CellSite } | undefined;
	if (arena === undefined || at?.$node === undefined || at.$site !== undefined || treeOf(entry)?.arena !== arena) return undefined;
	return { $type: (entry as { readonly $type: number }).$type, $record: at.$node };
}

export function refuseForeignEntry(entry: object, holder: EngineIdentity | undefined): void {
	const engine = handleArenaOf(entry)?.engine() ?? engineOf(entry);
	if (engine === undefined || holder === undefined || sameLanguage(engine, holder)) return;
	throw new Error(`cannot write a ${engine.language.name} ${isArenaNode(entry) && !isParsed(entry) ? 'record' : 'node'} into a side of a ${holder.language.name} node`);
}

function readCoordinateOf(entry: object): NodeCoordinate | undefined {
	return isParsed(entry) && sourceOf(entry) === Source.Ts ? coordinateOf(entry) : undefined;
}

export function refuseArenaEntries(trivia: TriviaSides<unknown>): void {
	forEachTriviaList(trivia, (entries) => {
		if (entries.some((entry) => typeof entry === 'object' && entry !== null && isArenaNode(entry))) throw new Error(NO_RECORDS);
	});
}

export function holdSideEntries(table: object, place: string, entries: readonly unknown[]): void {
	const trees = new Set<TreeToken>();
	for (const entry of entries) {
		if (typeof entry !== 'object' || entry === null) continue;
		const tree = readCoordinateOf(entry) === undefined ? undefined : treeTokenOf(entry);
		if (tree !== undefined) trees.add(tree);
	}
	const sides = sidesIn(table);
	let held = sideHolds.get(sides);
	if (held === undefined) sideHolds.set(sides, (held = new Map()));
	if (trees.size === 0) held.delete(place);
	else held.set(place, [...trees]);
}

export function isArenaNode(value: object): boolean {
	return handleArenaOf(value) !== undefined;
}

export function builtRecordOf(value: object, arena: Arena): number | undefined {
	const own = handleArenaOf(value);
	if (own === undefined) return undefined;
	const at = liveRecordAt(value, own);
	return own === arena && at !== undefined && !own.parsed(at) ? at : undefined;
}

/** The built cell naming `at`, a record or a TextRef, with the edges `changed` its site marks. */
export function builtCell(at: number, changed = 0): number {
	if (at >= 2 ** 30) throw new Error(`a built cell holds addresses below 2^30, not ${at}`);
	return at * 4 + changed;
}

/** The built cell of a unit of `kind`: an address in chunk 0, whose word is the kind; the blank arm's is the reserved offset. */
export function unitCell(kind: number, format: CellFormat): number {
	if (checkedKindId(kind) === BLANK_KIND_ID) return format.blankUnit * 4;
	if (kind >= format.blankUnit) throw new Error(`a unit cell holds kinds below ${format.blankUnit}, not ${kind}`);
	return kind * 4;
}

/** Writes the cell at `cell` of the drafted `record`, holding `value`. */
export function storeCell(arena: Arena, record: BuiltDraft, cell: number, value: unknown): void {
	record.data[record.base + cell] = cellOf(arena, value, record, cell, 0);
}

function cellOf(arena: Arena, value: unknown, record: BuiltDraft, word: number, item: number): number {
	if (value === undefined || value === null) return 0;
	if (typeof value === 'number') return unitCell(value, arena.format);
	if (typeof value === 'string') {
		const textRef = arena.textRef(BLANK_KIND_ID, value);
		arena.holdText(textRef.at);
		return builtCell(textRef.at);
	}
	const ref = arenaRefOf(value);
	if (typeof value === 'object' && ref?.arena !== arena) refuseOtherEngine(BUILT_RECORD, value, arena.owner);
	if (isLeafLiteral(value)) {
		arena.refuseOtherLanguage(value);
		const textRef = arena.textRef(value.$type, value[LEAF_TEXT]);
		arena.holdText(textRef.at);
		return builtCell(textRef.at);
	}
	if (ref === undefined && typeof value === 'object') return isRecordPosition(value) ? keptCell(arena, value) : parsedCell(arena, value, record, word, item);
	if (ref === undefined) throw new Error(`a built record holds only nodes its own engine built, not ${foreignValue(value)}`);
	if (ref.at !== undefined) return builtCell(arena.place(value as RecordHandle, record, word, item));
	const leaf = value as LeafHandle;
	refuseReleasedLeaf(leaf, arena);
	const textRef = arena.placeTextRef(leaf, leaf.$type, ref.text);
	if (leaf.$site !== undefined) arena.placeLeafSides(record, word, item, leaf.$site);
	arena.holdText(textRef.at);
	return builtCell(textRef.at);
}

/** Writes the count `value` to the word at `at` of a fresh record. */
export function storeCount(data: WritableWords, at: number, value: unknown): void {
	data[at] = (value as number) >>> 0;
}

/** Sets the presence bits `mask` of the word at `at` of a fresh record. */
export function storeFlag(data: WritableWords, at: number, mask: number): void {
	data[at] = (data[at]! | mask) >>> 0;
}

function keptCell(arena: Arena, { $at: at }: RecordPosition): number {
	arena.hold(at);
	return builtCell(at);
}

/**
 * The cell at `word` and `item` of the drafted `record` holding the untouched parsed node `value`: a copy of its record when it
 * has one of its kind; else its leaf's TextRef, its sides held at that site (`Arena.leafTextRef`); else its link
 * record, which names its holder, its site and its span, and holds its holder.
 *
 * @throws For a node no read produced, one read through an engine that does not read trees as records, and one whose
 * read is released (`refuseReleasedCoordinate`).
 */
function parsedCell(arena: Arena, value: object, record: BuiltDraft, word: number, item: number): number {
	const named = placedCoordinateOf(value);
	if (named === undefined) throw new Error(`a built record holds only nodes its own engine built or parsed, not ${foreignValue(value)}`);
	if (treeOf(value)?.arena !== arena) throw new Error(otherEngineRefusal(BUILT_RECORD, value, 'parsed'));
	const kind = (value as { readonly $type?: unknown }).$type;
	refuseReleasedCoordinate(value, named, arena);
	if (placesReadRecord(arena, named, kind)) return builtCell(arena.placeCopy(named.$node, record));
	return builtCell(arena.leafTextRef(record, word, item, named.$node, named.$site, typeof kind === 'number' ? kind : named.$type));
}

/** The coordinate of the node a read left that `value` is or holds the coordinate of, with its holder and its site; `undefined` for none. */
function placedCoordinateOf(value: object): (NodeCoordinate & { readonly $node: number; readonly $site?: CellSite }) | undefined {
	const coordinate = (isCoordinate(value) ? value : coordinateOf(value)) as (NodeCoordinate & { readonly $node?: number; readonly $site?: CellSite }) | undefined;
	return coordinate?.$node === undefined ? undefined : (coordinate as NodeCoordinate & { readonly $node: number; readonly $site?: CellSite });
}

/** Whether the node a read left that `named` names, placed as a value of kind `kind`, is its record: named by no site, at its record's kind or at none. */
function placesReadRecord(arena: Arena, named: { readonly $node: number; readonly $site?: CellSite }, kind: unknown): boolean {
	return named.$site === undefined && (typeof kind !== 'number' || kind === arena.kindAt(named.$node));
}

/** Whether `value`, placed in a built record of `arena`, is named there by a TextRef: a leaf literal, a built leaf, or a node a read of `arena` left that is not its record (`parsedCell`). */
function placesLeaf(arena: Arena, value: unknown): boolean {
	if (isLeafLiteral(value) || builtLeafOf(value) !== undefined) return true;
	if (typeof value !== 'object' || value === null || arenaRefOf(value) !== undefined || treeOf(value)?.arena !== arena) return false;
	const named = placedCoordinateOf(value);
	return named !== undefined && !placesReadRecord(arena, named, (value as { readonly $type?: unknown }).$type);
}

const BUILT_RECORD = 'a built record';

export function refuseOtherEngine(holder: string, value: object, owner: object): void {
	const built = arenaRefOf(value)?.arena;
	const arena = built ?? treeOf(value)?.arena;
	if (arena !== undefined && arena.owner !== owner) throw new Error(otherEngineRefusal(holder, value, built !== undefined && !isParsed(value) ? 'built' : 'parsed'));
}

function otherEngineRefusal(holder: string, value: object, made: 'parsed' | 'built'): string {
	const kind = (value as { readonly $type?: unknown }).$type ?? coordinateOf(value)?.$type;
	return `${holder} holds only nodes its own engine built or parsed, not a node of kind ${String(kind)} another engine ${made}`;
}

function foreignValue(value: unknown): string {
	if (typeof value !== 'object' || value === null) return `a ${typeof value}`;
	const kind = (value as { readonly $type?: unknown }).$type;
	if (typeof kind !== 'number') return `an object with keys ${Object.keys(value).slice(0, 6).join(', ')}`;
	if (coordinateOf(value) !== undefined || isParsed(value)) return `a node of kind ${kind} read from a tree`;
	return `an object node of kind ${kind}`;
}

/** Writes the list cell at `cell` of the drafted `record`: a run of `items.length` one-word cells after their number. */
export function storeList(arena: Arena, record: BuiltDraft, cell: number, items: readonly unknown[]): void {
	if (items.length === 0) return;
	for (let item = 2 ** arena.format.nodeId.itemBits; item < items.length; item++) if (placesLeaf(arena, items[item])) throw new Error(leafItemPastNames(item, arena.format.nodeId));
	const run = arena.run(items.length);
	record.data[record.base + cell] = builtCell(run.at);
	arena.placingLeaves(() => {
		for (let n = 0; n < items.length; n++) run.data[run.base + 1 + n] = cellOf(arena, items[n], record, cell, n);
	});
}

export function storeListOptions(arena: Arena, record: BuiltDraft, delimiter: number | undefined, separator: number | undefined): void {
	arena.setListOptions(record, delimiter, separator);
}

function keepsAt(arena: Arena, record: BuiltDraft, word: number, value: unknown): boolean {
	const kept = record.kept;
	if (kept !== undefined && word in kept) return kept[word] === value && !(record.keeps && typeof value === 'object');
	const cell = decodeCell(arena, record.data[record.base + word]!);
	if (cell.form === 'absent') return value === undefined || value === null;
	if (cell.form === 'unit') return cell.kind === value;
	return cell.form === 'text' && typeof value === 'string' && arena.memberAt(headerKind(record.data[record.base]!, arena.format), word, arena.textOf(cell.text)) === value;
}

export function patchCell(arena: Arena, record: BuiltDraft, word: number, value: unknown): void {
	if (keepsAt(arena, record, word, value)) return;
	const replaced = record.data[record.base + word]!;
	storeCell(arena, record, word, value);
	(record.patched ??= []).push(word);
	try {
		arena.takeOver(record, word, replaced);
	} finally {
		arena.dropCell(replaced, false);
	}
}

export function patchList(arena: Arena, record: BuiltDraft, word: number, items: readonly unknown[]): void {
	const kept = record.keeps ? undefined : record.kept?.[word];
	if (Array.isArray(kept) && kept.length === items.length && items.every((item, n) => item === kept[n])) return;
	arena.dropCell(record.data[record.base + word]!, true);
	record.data[record.base + word] = 0;
	(record.patched ??= []).push(word);
	storeList(arena, record, word, items);
}

export function patchCount(record: BuiltDraft, word: number, value: unknown): void {
	storeCount(record.data, record.base + word, value);
}

export function patchFlag(record: BuiltDraft, word: number, mask: number, on: unknown): void {
	const at = record.base + word;
	record.data[at] = on ? (record.data[at]! | mask) >>> 0 : (record.data[at]! & ~mask) >>> 0;
}
