import type {
	AnyUntypedNode,
	ByteSpan,
	CommitScope,
	EngineIdentity,
	ErrorRegion,
	NodeCoordinate,
	ParseOptions,
	UnitSidesWire,
	WireNode
} from '@sittir/types';
import { closes, runWithin, type OpenScope } from './commit-scope.ts';
import { bindTree, engineOf, isLive, sameLanguage, treeArena, type TreeEngineHandle } from './engine-scope.ts';
import { asReadOutput, cellNameOf, coordinateIndex, coordinateOf, forEachReadObject, holdParsedCoordinate, holdParsedTree, type KindView, keyName, namesIn, type ReadOutput, refuseReleasedCoordinate, isUnitItem, toDetachedNodeData, unitPlaces } from './node-data.ts';
import { decodeTree, isCoordinate } from './read.ts';
import { mintTreeToken, nameInTree, nativeTreeOf, registerTree, treeOf, treeTokenOf, type NativeTree, type TreeToken } from './tree-token.ts';
import type { ChunkWords, ReadIdentity, TreeHandle, TriviaSideName } from './read.ts';
import type { NamedLeaf, TreeQuery } from './query.ts';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { checkedKindId } from './kind-id.ts';
import { addressOf, builtSideWords, chunkOf, decodeBuiltSide, decodeCell, decodeListCell, decodeSideAtSite, unpackedSite, decodePosition, decodeSideRead, decodeSideRows, decodeSideSource, decodeSideSpan, headerGapCodes, headerGapKinds, headerKind, headerSideBits, leafItemPastNames, packedSite, sideRowsHead, sideSiteRow, sideUnderRows, storedSeparatorIn, siteIndexIn, siteKey, sideFieldOffset, tableRowWords, type BaseSlice, type BuiltSide, type HeldSpan, type SideRowsHead, siteOfKey, type SideSpan, withKind, wordMaskOf, wordOf, type CellFormat, type CellSite, type SideRows, type RecordCell } from './record-cell.ts';
import { decodeTextRef, textRefWords, type TextRefFields } from './text-ref.ts';
import { isKeptRun, ListChange, type KeptRun } from './draft-list.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { BaseRows, isSameSpan, isWithin, spanOver, withoutEnds, type NotedRange, type OuterSide } from './base-slice.ts';
import { ReplacementTable } from './replacement-table.ts';
import { lostFlanks } from './flanks.ts';
import { byteIndexTable, indexAt, type ByteIndexTable } from './span.ts';
import { builtLeafOf, arenaRefOf, handleArenaOf, liveRecordAt, packSite, refuseReleasedLeaf, siteOf, type ArenaRecordRef } from './built-ref.ts';
import { isPlaced, leafLiteral, notePlace, type LeafLiteral, type LeafPlace } from './leaf-literal.ts';
import { cacheOf, freedRecord, linkUnder, parsedLeaf, parsedPosition } from './record-view.ts';
import { memberIn } from './spelled.ts';
import { CALLBACK_IN_BUILD, endRoot, HANDLE, heldRootOf, isBeingUpdated, isExpired, isInCallback, isLeafHandle, isLeafLiteral, isRecordPosition, LEAF_TEXT, LINK, NO_READ_ROUTES, NO_STEP, noteChange, OTHER_READ, OWN_LINK, ownStartOf, PLACED_WHILE_UPDATED, refuseExpiredLink, RELEASE_COUNT, replaceStart, resolveRoot, RETURNED_ROOT, SCOPE_IN_BUILD, takeMembers, UPDATE_IN_BUILD, type LeafHandle, type LeafMaker, type LeafSite, type Link, type NoReadRoute, type RecordHandle, type RecordPosition, type RouteRoot, type RouteStep, type Routed, type RoutedCoordinate, type TreeOwner } from './handle.ts';
import { keepExemplar } from './exemplars.ts';
import { forEachTriviaList, mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';

/** A built leaf's text as its arena holds it: the packed address of its whole TextRef, 0 before its leaf is first placed, its text, and the words of the TextRef chunk it lies in. */
export interface BuiltText {
	readonly at: number;
	readonly text: string;
	readonly data?: ChunkWords;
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
	readonly live: number | undefined;
	readonly kept: Readonly<Record<number, unknown>> | undefined;
	patched: (readonly [word: number, given: unknown])[] | undefined;
	placedSides: { readonly key: number; readonly cells: readonly number[]; readonly row: number | undefined }[] | undefined;
	start: RouteRoot | undefined;
	holds: boolean;
	keeps: boolean;
	claim: Claim | undefined;
}

/** A replacement table: the ranges its changed records' edits replaced, by record. */
interface HeldTable {
	readonly rows: Map<number, BaseRows>;
	readonly table: ReplacementTable<number>;
}

type Wrap = (data: object, tree: TreeHandle) => unknown;

export interface ArenaChunks {
	readonly words: readonly WritableWords[];
}

export interface ArenaCensus {
	readonly entries: number;
	readonly counts: number;
	readonly textRefs: number;
	readonly poolEntries: number;
	readonly holds: number;
}

export interface ArenaChunk<A extends WritableWords | Uint8Array> {
	readonly chunk: number;
	readonly allocation: number;
	readonly data: A;
	readonly meta: Uint8Array;
	readonly freed: readonly number[];
	readonly sealed?: { readonly chunk: number; readonly meta: Uint8Array };
}

export interface ArenaRecords extends Required<Pick<TreeHandle, 'snapshotLayouts' | 'slotLayouts' | 'slotSeparator'>> {
	readonly format: CellFormat;
	readonly owner: object;
	readonly kinds: KindView;
	words(length: number, own: boolean): ArenaChunk<WritableWords>;
	textRefs(least: number): ArenaChunk<WritableWords>;
	bump(at: number): void;
	copy(batch: WritableWords): number;
	copiedChanged(): readonly number[];
	release(at: number, held: number): void;
	reserve(releases: number): void;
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

const FEWEST_ROWS_SWEPT = 1024;
const LIVE_WORD = 0;
const STRINGS_WRITTEN_WORD = 1;
const ENTRY_SLOTS_WORD = 2;
const ENTRY_COUNTS_WORD = 3;
const SLOT_SATURATED = 0x7fff;
const SECOND_WORD = 0x8000;
const TEXT_REF_BITS_WORD = 2;
const ENTRY_MIN_BYTES = 8;
const LONGEST_TEXT_ENCODED_BY_UNIT = 32;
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

interface CommitMark extends OpenScope {
	readonly unread: RouteRoot;
	readonly minted: number;
}

interface Prepared {
	readonly start: RouteRoot;
	readonly next: RouteRoot;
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
	const length = text.length;
	if (((at + length + 3) & ~3) > data.length) return undefined;
	if (length <= LONGEST_TEXT_ENCODED_BY_UNIT) {
		let index = 0;
		for (; index < length; index++) {
			const unit = text.charCodeAt(index);
			if (unit >= 0x80) break;
			data[at + index] = unit;
		}
		if (index === length) return length;
	}
	const { read, written } = encoder.encodeInto(text, data.subarray(at));
	return read === length && ((at + written + 3) & ~3) <= data.length ? written : undefined;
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

	take(chunk: number, size: number): number {
		const word = this.#marks.at(chunk);
		const { length } = this.chunks[chunk]!;
		if (word + size > length) throw new Error(`a built arena's chunk ${chunk} came back with ${length - word} units of room, short of ${size}`);
		this.#marks.set(chunk, word + size);
		return word;
	}

	#claim(chunk: number, size: number): { readonly chunk: number; readonly word: number; readonly data: A } {
		const word = this.take(chunk, size);
		return { chunk, word, data: this.chunks[chunk]! };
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

function metaWords(meta: Uint8Array): Uint32Array {
	return new Uint32Array(meta.buffer, meta.byteOffset, meta.byteLength >>> 2);
}

function entryHolds(meta: Uint8Array, cells: Uint32Array): Uint16Array {
	return new Uint16Array(meta.buffer, meta.byteOffset + ENTRY_COUNTS_WORD * 4, cells[ENTRY_SLOTS_WORD]!);
}

function startsAt(holds: Uint16Array, byte: number): boolean {
	const slot = holds[byte >>> 3];
	return (byte & 3) === 0 && slot !== undefined && (slot & SLOT_SATURATED) !== 0 && (slot & SECOND_WORD) === (byte & 4 ? SECOND_WORD : 0);
}

function hasBit(words: Uint32Array, from: number, bit: number): boolean {
	return ((words[from + (bit >>> 5)]! >>> (bit & 31)) & 1) === 1;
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
const RETURNED: TreeOwner<RouteRoot> = { start: UNSCOPED, follow: () => {}, refusal: RETURNED_ROOT };
const OUTSIDE_ARENA: SideRoute = Object.freeze({ link: Object.freeze(startOf(UNREAD, 0, 0, OTHER_READ)), step: NO_STEP });
const UNROUTED_VIEW = 'this view of a read was reached by no route from its root, so it names no read';
const DISPOSED_ENGINE = 'engine disposed; write it through a live engine';
const NO_VIEW = "a side of an arena's node is read through a view of the node, and no view was given";

function noLongerHolds(holder: number, node: string): string {
	return `the record at ${holder} no longer holds ${node} where its route says`;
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
const NO_BUILT_SIDE: BuiltSide = { delimiter: undefined, separator: undefined, trailingChoice: undefined, flanks: undefined, slots: undefined };
const NO_WORDS: readonly number[] = [];
const NO_REFS: ReadonlySet<number> = new Set();
const NO_RECORDS = "a side names an arena's record, and its engine keeps no arena";
const OTHER_ENGINE_RECORD = "cannot write another engine's record into a side: a side holds only its holder's engine's records";

export type BuiltPlaceRow =
	| readonly [word: number]
	| readonly [word: number, bit: number, storageKey: string]
	| readonly [side: 'side', delimiter: boolean, separator: boolean]
	| readonly [word: number, run: boolean, storageKey: string];

type CellPlace = Extract<BuiltPlaceRow, readonly [number, boolean, string]>;

const isPatched = ({ patched }: BuiltDraft, word: number): boolean => patched !== undefined && patched.some(([at]) => at === word);

const sameCell = (cell: number): number => cell;

export function isCellPlace(row: BuiltPlaceRow): row is CellPlace {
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
	readonly #holds: (Uint16Array | undefined)[] = [];
	readonly #bump: ArenaRecords['bump'];
	readonly #copy: ArenaRecords['copy'];
	readonly #copiedChanged: ArenaRecords['copiedChanged'];
	readonly #batch = new Uint32Array(COPIED_AT + 16);
	readonly #release: (at: number, held: number, movesCount: boolean) => void;
	readonly #reserve: ArenaRecords['reserve'];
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
	readonly #replacements: (Map<number, HeldTable> | undefined)[] = [];
	#rowsGiven = 0;
	#rowsSweepAt = FEWEST_ROWS_SWEPT;
	readonly #unwritten = new Set<number>();
	#table: number | undefined;
	readonly #textRefAt: (Map<number, BuiltText> | undefined)[] = [];
	readonly #sourceTexts: (Map<number, SourceText> | undefined)[] = [];
	readonly #textRefChunks: (TextRefChunk | undefined)[] = [];
	readonly #unitSpan: ArenaRecords['unitSpan'];
	readonly #exemplars: object[] = [];
	readonly #minted: number[] = [];
	readonly #mintedWords: (WritableWords | undefined)[] = [];
	readonly #published: MintedRange[] = [];
	readonly #notedLeaves: (LeafLiteral | undefined)[] = [];
	#notedLeafCount = 0;
	#mintedCount = 0;
	#scopeStart = 0;
	readonly #commits: CommitMark[] = [];
	#commitCount = 0;
	readonly #moved: (object | undefined)[] = [];
	#movedCount = 0;
	#scopes = 0;
	#unread = UNSCOPED;
	#updated: RouteRoot | undefined;
	#receiver: object | undefined;
	#rewritten: object | undefined;
	#repeated = false;
	readonly #sharedAt: number[] = [];
	readonly #claims: Claim[] = [];
	readonly #survivors: Claim[] = [];
	readonly #pairs: BuiltDraft[] = [];
	readonly #pairSites: number[] = [];
	readonly #pairOf = new Map<number, number>();
	readonly #left: number[] = [];
	readonly #leftLinks: (Link | null)[] = [];
	readonly #pairLinks: (Link | null)[] = [];
	readonly #leftWords: WritableWords[] = [];
	readonly #leftAt: number[] = [];
	readonly #unshared: (readonly [words: WritableWords, at: number, value: number])[] = [];
	#prepared: Prepared | undefined;
	readonly #follows = (view: object): void => this.#follow(view as RecordHandle);

	constructor(records: ArenaRecords, wrap: Wrap, handle: TreeEngineHandle, views: BuiltViews) {
		const { format, owner, kinds, words, textRefs, bump, copy, copiedChanged, release, reserve, cross, crossKeepingFailure, onFreed, read, entryText, parse, unitSpan, query, snapshotLayouts, slotLayouts, slotSeparator } = records;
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
		this.#copiedChanged = copiedChanged;
		this.#release = (at, held, movesCount) => {
			if (movesCount) this.#releaseCount++;
			this.#leafHolder = undefined;
			release(at, held);
		};
		this.#reserve = reserve;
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
				const cells = (this.#cells[chunk] = metaWords(meta));
				this.#holds[chunk] = entryHolds(meta, cells);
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
		this.#cells[chunk] = metaWords(read.meta);
		return (this.#textRefChunks[chunk] = read);
	}

	#sweep(chunks: readonly number[]): void {
		for (const chunk of chunks) {
			for (const text of this.#poolTexts[chunk] ?? []) if (this.#pool.get(text) !== undefined && chunkOf(this.#pool.get(text)!, this.format) === chunk) this.#pool.delete(text);
			this.#poolTexts[chunk] = undefined;
			this.#words.forget(chunk);
			this.#bytes.forget(chunk);
			this.#refs.forget(chunk);
			this.#tables[chunk] = undefined;
			this.#replacements[chunk] = undefined;
			this.#allocations[chunk] = 0;
			const read = this.#parsedChunks[chunk];
			if (read !== undefined) this.#parsedChunks[chunk] = read instanceof Uint8Array ? RELEASED_BYTES : RELEASED_WORDS;
			this.#cells[chunk] = undefined;
			this.#holds[chunk] = undefined;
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
		const claims = this.#claims.length;
		const shared = this.#sharedAt.length;
		const pairs = this.#pairs.length;
		const left = this.#left.length;
		const survivors = this.#survivors.length;
		const notedLeaves = this.#notedLeafCount;
		if (this.#scopes === 0) this.#scopeStart = minted;
		this.#scopes++;
		try {
			const built = build();
			if (publishes) {
				if (this.#notedLeafCount !== notedLeaves) this.#settleNotedLeaves(notedLeaves, true);
				if (this.#claims.length !== claims || this.#sharedAt.length !== shared || this.#movedCount !== moved) this.#settlePlaces(built, claims, shared, moved);
				if (this.#scopes > 1) this.#keepPublished(minted);
			}
			return built;
		} catch (error) {
			this.#claims.length = claims;
			this.#sharedAt.length = shared;
			this.#settleNotedLeaves(notedLeaves, false);
			if (this.#updated !== undefined) this.#unborrow(minted, pairs, left, survivors);
			this.#abandon(minted, moved);
			throw error;
		} finally {
			if (--this.#scopes === 0) {
				this.#closeTable();
				if (this.#commits.length === 0) this.#forgetMinted(0);
				if (this.#published.length > 0) this.#published.length = 0;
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

	#abandon(minted: number, moved: number): void {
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
		return runWithin(this.#commits, mark, (scope) => this.#close(scope), () => this.#ownResult(build(), mark));
	}

	#ownResult<T>(built: T, mark: CommitMark): T {
		if (typeof built !== 'object' || built === null || isLeafLiteral(built)) return built;
		if (!isRecordPosition(built)) return (isLeafHandle(built) || treeTokenOf(built) === this.token ? toDetachedNodeData(built as unknown as AnyUntypedNode, this.kinds) : built) as T;
		const at = this.liveAt(built);
		const link = this.linkOf(built);
		const isDocument = this.isRoot(at);
		const made = built.$cellWord === OWN_LINK && link!.link === null ? this.#mintedAt(at, mark.minted) : -1;
		if (made < 0) {
			const own = this.placeCopy(at);
			this.#untake(own);
			return this.#ownRoot(own, BUILT_OWNER, isDocument) as T;
		}
		this.#mintedWords[made] = RELEASED_WORDS;
		endRoot(link as RouteRoot, RETURNED);
		this.#releaseCount++;
		return this.#ownRoot(at, link!.read, isDocument) as T;
	}

	#ownRoot(at: number, read: Link['read'], isDocument: boolean): object {
		const start = startOf(at, this.#allocationOf(at), 0, read);
		return isDocument ? this.#documentView(at, start) : this.node(at, start, OWN_LINK);
	}

	#mintedAt(at: number, from: number): number {
		for (let n = this.#mintedCount - 1; n >= from; n--) if (this.#minted[n] === at && this.#current(at, this.#mintedWords[n]!)) return n;
		return -1;
	}

	#open(): CommitMark {
		const number = ++this.#commitCount;
		const mark: CommitMark = { number, unread: unreadIn(number), minted: this.#mintedCount, closed: false };
		this.#commits.push(mark);
		this.#unread = mark.unread;
		return mark;
	}

	commit(): CommitScope {
		if (this.#scopes > 0) throw new Error(SCOPE_IN_BUILD);
		const mark = this.#open();
		return { [Symbol.dispose]: () => this.#close(mark) };
	}

	#ownedByHandle(at: number): boolean {
		const { counts, index } = this.#countAt(at);
		return (counts[index]! & this.format.countOwned) !== 0 && (counts[index]! & this.format.countSaturated) !== 0;
	}

	#close(mark: CommitMark): void {
		if (mark.closed) return;
		const releases = closes(this.#commits, mark, this.#scopes > 0, this.#handle.current);
		this.#unread = this.#commits.at(-1)?.unread ?? UNSCOPED;
		if (!releases) return;
		for (let n = mark.minted; n < this.#mintedCount; n++) {
			const at = this.#minted[n]!;
			if (this.#current(at, this.#mintedWords[n]!) && this.#ownedByHandle(at)) this.release(at);
		}
		this.#forgetMinted(mark.minted);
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
		const index = this.#ordinalIn(table, at);
		if (index === undefined) throw new Error(`no built entry starts at ${at}`);
		if (index >= table.counts.length) throw new Error(`the built entry at ${at} has no count`);
		return { counts: table.counts, index };
	}

	#ordinalIn(table: CountTable, at: number): number | undefined {
		const word = wordOf(at, this.format);
		const block = word >>> 6;
		const bit = word & 63;
		const lo = table.bits[block << 1]!;
		const hi = table.bits[(block << 1) | 1]!;
		const starts = bit < 32 ? (lo >>> bit) & 1 : (hi >>> (bit - 32)) & 1;
		return starts === 0 ? undefined : table.ranks[block]! + (bit < 32 ? popcount(lo & ((1 << bit) - 1)) : popcount(lo) + popcount(hi & ((1 << (bit - 32)) - 1)));
	}

	#isHeld(at: number): boolean {
		const table = this.#liveTable(chunkOf(at, this.format));
		const index = table === undefined ? undefined : this.#ordinalIn(table, at);
		return index !== undefined && (table!.counts[index]! & this.format.countSaturated) !== 0;
	}

	place(node: RecordHandle, record: BuiltDraft, word: number, item: number): number {
		const at = node.$at;
		const pair = this.#pairOf.size === 0 ? undefined : this.#pairOf.get(at);
		if (pair !== undefined) return this.#placePair(node, pair, record, word, item);
		if (this.#take(node)) {
			this.#placeAt(node, this.#startIn(record), word, item);
			return at;
		}
		if (this.#survives(node)) return this.#placeSurvivor(node, record, word, item);
		const own = this.placeCopy(at);
		if (this.#placedHere(node)) this.#claim(node, this.#placeOf(own, this.#startIn(record), word, item));
		return own;
	}

	#survives({ $link: link, $cellWord: word }: RecordHandle): boolean {
		return this.#updated !== undefined && link != null && word !== undefined && word >= 0 && !this.parsed(link.at) && heldRootOf(link) === this.#updated;
	}

	#placeSurvivor(node: RecordHandle, record: BuiltDraft, word: number, item: number): number {
		const stands = record.live !== undefined && node.$link!.at === record.live && node.$cellWord === word && node.$item === item;
		const own = stands ? node.$at : this.placeCopy(node.$at);
		this.#survivors.push({ node, place: this.#placeOf(own, this.#startIn(record), word, item), made: undefined });
		return own;
	}

	placeKept(position: RecordPosition, record: BuiltDraft, word: number, item: number): number {
		const { $at: at, $link: link = null, $cellWord: from = NO_STEP, $item: index = -1 } = position;
		if (link !== null && link.at === record.live) {
			if (from !== word || index !== item) this.#leave(link.at, link, from, index);
			return at;
		}
		if (link === null || this.#updated === undefined || this.parsed(link.at) || heldRootOf(link) !== this.#updated) {
			this.hold(at);
			return at;
		}
		this.#leave(link.at, link, from, index);
		return at;
	}

	placeRuns(record: BuiltDraft, word: number, change: ListChange): boolean {
		const { copyOf: from, live } = record;
		if (from === undefined || (live === undefined && !this.parsed(from)) || change.length > 2 ** this.format.nodeId.itemBits || this.#sitesIn(from, word)) return false;
		const items = this.#rowCells(this.words(from, word + 1)[wordOf(from, this.format) + word]!);
		return this.placingLeaves(() => {
			const survivors = this.#survivors.length;
			const values = live === undefined ? undefined : this.#valueCells(record, word, change);
			if (values !== undefined && this.#survivors.length === survivors && unchangedRun(change, items, values)) return true;
			if (live === undefined) this.dropCell(record.data[record.base + word]!, true);
			record.data[record.base + word] = 0;
			(record.patched ??= []).push([word, change]);
			if (change.length === 0) return true;
			const run = this.run(change.length);
			record.data[record.base + word] = builtCell(run.at);
			let [at, next] = [0, 0];
			for (const piece of change.pieces) {
				if (isKeptRun(piece)) {
					this.#keepRun(record, word, change, piece, items, run, at);
					if (live !== undefined && at !== piece.start) this.#leave(live, this.#pairLinks[this.#pairOf.get(record.at)!]!, word, piece.start, piece.length);
					at += piece.length;
				} else
					for (const value of piece) {
						run.data[run.base + 1 + at] = values === undefined ? cellOf(this, value, record, word, at) : values[next++]!;
						at++;
					}
			}
			return true;
		});
	}

	#valueCells(record: BuiltDraft, word: number, change: ListChange): number[] {
		const cells: number[] = [];
		let at = 0;
		for (const piece of change.pieces) {
			if (isKeptRun(piece)) at += piece.length;
			else for (const value of piece) cells.push(cellOf(this, value, record, word, at++));
		}
		return cells;
	}

	#keepRun(record: BuiltDraft, word: number, change: ListChange, { start, length }: KeptRun, items: ChunkWords, { data, base }: BuiltPlace, at: number): void {
		const to = base + 1 + at;
		if (record.live !== undefined) return data.set(items.subarray(start, start + length), to);
		for (let n = 0; n < length; n++) {
			const found = decodeCell(this, items[start + n]!);
			if (found.form === 'child') this.hold(found.at);
			data[to + n] = found.form === 'child' ? builtCell(found.at) : found.form === 'absent' || found.form === 'unit' ? items[start + n]! : cellOf(this, change.item(start + n), record, word, at + n);
		}
	}

	#sitesIn(at: number, word: number): boolean {
		return this.#sidesAt(at).rows.sites.some(([key]) => siteOfKey(key, this.format).word === word);
	}

	#leave(holder: number, link: Link | null, word: number, item: number, count = 1): void {
		this.#left.push(holder, word, item, count);
		this.#leftLinks.push(link);
	}

	#placePair(node: RecordHandle, pair: number, record: BuiltDraft, word: number, item: number): number {
		const sites = this.#pairSites;
		const [holder, from, index] = [sites[pair * 3]!, sites[pair * 3 + 1]!, sites[pair * 3 + 2]!];
		if (holder !== record.live || from !== word || index !== item) this.#leave(holder, this.#pairLinks[pair]!, from, index);
		this.#linkUnder(node, this.#startIn(record), word, item);
		return this.#pairs[pair]!.live!;
	}

	placeCopy(at: number): number {
		return this.#ownCell(builtCell(at), false) >>> 2;
	}

	#ownCell(cell: number, run: boolean): number {
		return this.#ownCells([cell, run ? this.format.held.run : this.format.held.record])[COPIED_AT]!;
	}

	#ownCells(cells: readonly number[]): WritableWords {
		const batch = COPIED_AT + cells.length > this.#batch.length ? new Uint32Array(COPIED_AT + cells.length) : this.#batch.fill(0);
		batch.set(cells, COPIED_AT);
		let changed = 0;
		try {
			for (let words = 1; words !== 0; batch[3] = 1) {
				const resumes = batch[3] === 1;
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
				changed = batch[3]!;
				if (words !== 0 && resumes && batch[1] === from) throw new Error(`a copy found no room for ${words} words in the chunk opened for them`);
			}
		} catch (error) {
			for (let n = 0; n < cells.length; n += 2) {
				const own = batch[COPIED_AT + n]!;
				if (own !== cells[n]) this.dropCell(own, cells[n + 1] === this.format.held.run);
			}
			throw error;
		}
		if (changed > 0) this.#ownRows(this.#copiedChanged());
		return batch;
	}

	/** Gives the copy of each changed record of `copied`, pairs of a record and its copy, rows of its own in the open edit's table, which it then names in place of its source's. */
	#ownRows(copied: readonly number[]): void {
		const table = this.#openTable();
		for (let n = 0; n < copied.length; n += 2) {
			const [from, to] = [copied[n]!, copied[n + 1]!];
			const base = this.#baseIn(to)!;
			this.#give(table, to, this.#rowsOf(from, base).copy());
			if (base.table === table) continue;
			const side = this.#sideUnder(to);
			const words = this.#chunk(side, 1);
			const at = wordOf(side, this.format);
			this.#holdMore(table);
			words[at + sideFieldOffset(words, at, words[at]!, this.format, this.format.sideTable)] = table;
			this.drop(base.table, this.format.held.table, false);
		}
		if (this.#scopes === 0) this.#closeTable();
	}

	/** The address of the replacement table the changed records an edit makes name: its updated root's, or else one of its own. The edit holds it until it ends (`#closeTable`). */
	#openTable(): number {
		if (this.#table !== undefined) return this.#table;
		const own = this.#updated === undefined ? undefined : this.#baseIn(this.#updated.at)?.table;
		if (own === undefined) return (this.#table = this.#newTable());
		this.#holdMore(own);
		return (this.#table = own);
	}

	#closeTable(): void {
		const table = this.#table;
		this.#table = undefined;
		if (table !== undefined && this.#isHeld(table)) this.drop(table, this.format.held.table, false);
	}

	#newTable(): number {
		const at = this.push(Array.from({ length: this.format.table.words }, () => 0), 1);
		const rows = new Map<number, BaseRows>();
		(this.#replacements[chunkOf(at, this.format)] ??= new Map()).set(at, { rows, table: new ReplacementTable(rows) });
		this.#unwritten.add(at);
		return at;
	}

	#give(table: number, holder: number, rows: BaseRows): void {
		this.#rowsGiven += 1 + rows.size;
		if (this.#rowsGiven >= this.#rowsSweepAt) this.#sweepReplacements();
		this.#changing(table).give(holder, rows);
	}

	/** Forgets the ranges of every released record and table, once as many are held anew as the last sweep kept. */
	#sweepReplacements(): void {
		this.#crossReleases();
		this.#rowsGiven = 0;
		for (const tables of this.#replacements) {
			for (const [at, { rows }] of tables ?? []) {
				if (!this.#isHeld(at)) tables!.delete(at);
				else
					for (const [holder, own] of rows) {
						if (this.#isHeld(holder)) this.#rowsGiven += 1 + own.size;
						else rows.delete(holder);
					}
			}
		}
		this.#rowsSweepAt = Math.max(FEWEST_ROWS_SWEPT, 2 * this.#rowsGiven);
	}

	#tableAt(at: number): HeldTable | undefined {
		return this.#replacements[chunkOf(at, this.format)]?.get(at);
	}

	/** The ranges of its base slice `base` that edits of the changed record at `at` replaced. */
	#rowsOf(at: number, { table }: BaseSlice): BaseRows {
		return this.#tableAt(table)!.table.rowsOf(at);
	}

	/** The table at `at`, about to be changed: its rows are written again before the next render (`writeReplacements`). */
	#changing(at: number): ReplacementTable<number> {
		this.#unwritten.add(at);
		return this.#tableAt(at)!.table;
	}

	/** Writes the rows of each replacement table an edit changed since they were last written, sorted by record and key, as native code finds them. Every render of what a builder placed comes after it. */
	writeReplacements(): void {
		if (this.#unwritten.size === 0) return;
		this.#crossReleases();
		for (const at of this.#unwritten) {
			const held = this.#tableAt(at);
			if (held !== undefined && this.#isHeld(at)) this.#writeRows(at, held.rows);
			this.#unwritten.delete(at);
		}
	}

	#writeRows(table: number, rows: Map<number, BaseRows>): void {
		const written: (readonly [holder: number, start: number, end: number, key: number])[] = [];
		for (const [holder, own] of rows) {
			if (this.#isHeld(holder)) for (const row of own.replaced()) written.push(tableRowWords(holder, row, this.format));
			else rows.delete(holder);
		}
		written.sort(([one, , , key], [other, , , otherKey]) => one - other || key - otherKey);
		const at = this.#rowsEntry(table, written.length);
		const data = this.#chunk(at, 1);
		const first = wordOf(at, this.format) + 1;
		for (const [n, row] of written.entries()) data.set(row, first + n * this.format.table.rowWords);
	}

	/** The entry for the `count` rows of the table at `table`: the one it has where that holds as many, else a new one, the old one given up as one of none. */
	#rowsEntry(table: number, count: number): number {
		const words = this.#chunk(table, 1);
		const word = wordOf(table, this.format);
		const held = words[word]!;
		const old = held === 0 ? undefined : this.#chunk(held, 1);
		const start = wordOf(held, this.format);
		if (old?.[start] === count) return held;
		const { rowWords, words: fewest } = this.format.table;
		const size = Math.max(fewest, 1 + count * rowWords);
		const { data, base, at } = this.#place(size, 1, size >= this.format.longRunWords);
		data[base] = count;
		words[word] = at;
		if (old !== undefined) {
			old[start] = 0;
			this.drop(held, this.format.held.table, false);
		}
		return at;
	}

	#movable(node: RecordHandle): CountAt | undefined {
		const { $at: at, $link: link, $cellWord: word } = node;
		if (word !== OWN_LINK || link == null || link.link !== null || this.parsed(at) || link === this.#updated || this.#isReceiver(node)) return undefined;
		if (isBeingUpdated(link)) throw new Error(PLACED_WHILE_UPDATED);
		if ((link as RouteRoot).scope < this.#unread.scope) return undefined;
		this.#crossReleases();
		const count = this.#countAt(at);
		return (count.counts[count.index]! & this.format.countOwned) === 0 ? undefined : count;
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
		takeMembers(view, this.node(view.$at, view.$link, view.$cellWord, view.$item));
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
		if (node.$cellWord !== OWN_LINK || root === OUTSIDE_ARENA.link || topOf(own) !== topOf(place)) return false;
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
		replaceStart(start, next, this.#follows);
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
		if (this.#scopes > 0) {
			this.#moved[this.#movedCount++] = node;
			this.#moved[this.#movedCount++] = node.$link as RouteRoot;
		}
		this.#linkUnder(node, holder, word, item);
		if (this.#scopes === 0) noteChange(ownStartOf(node));
	}

	#linkUnder(node: RecordHandle, holder: Link, word: number, item: number): void {
		const own = node.$link as RouteRoot;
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

	noteLeaf(leaf: LeafLiteral, record: BuiltDraft, word: number, item: number): void {
		if (leaf[HANDLE] !== this.#handle) return;
		notePlace(leaf, this.#startIn(record), word, item);
		this.#notedLeaves[this.#notedLeafCount++] = leaf;
	}

	#settleNotedLeaves(from: number, kept: boolean): void {
		for (let n = from; n < this.#notedLeafCount; n++) {
			if (!kept) notePlace(this.#notedLeaves[n]!, undefined, 0, -1);
			this.#notedLeaves[n] = undefined;
		}
		this.#notedLeafCount = from;
	}

	leafRoute({ holder, at, item }: LeafPlace): OwnerRoute {
		this.#crossReleases();
		const link = holder as RouteRoot;
		refuseExpiredLink(link);
		this.#refuseOtherHolder(link);
		return this.#routeUp(link, [typeof at === 'object' ? at : this.#stepsAt(link.at, at as number, item)]);
	}

	#startIn(record: BuiltDraft): RouteRoot {
		return (record.start ??= startOf(record.at, this.#allocations[chunkOf(record.at, this.format)]!, this.#unread.scope, BUILT_OWNER));
	}

	/** Takes one more count of the entry at `at`, a builder's or a read's, for a holder that only names it: a count the handle naming it holds stays with that handle. */
	hold(at: number): void {
		this.#crossReleases();
		this.#holdMore(at);
	}

	#holdMore(at: number): void {
		const { counts, index } = this.#countAt(at);
		this.#countOneMore(at, counts, index);
	}

	/** Holds once more what the cell `cell` names, and answers the cell its new holder keeps: a record or run held once more, by the same cell; the TextRef of a leaf or captured text copied (`#copyTextRef`). */
	holdCell(cell: number): number {
		if (cell === 0) return cell;
		const at = cell >>> 2;
		if (chunkOf(at, this.format) === 0) return cell;
		if (this.textRefs(at) !== undefined) return builtCell(this.#copyTextRef(at), cell & 3);
		this.hold(at);
		return cell;
	}

	/** Takes one more hold of the pool entry at `at`, a builder's or a parsed source's: in its slot, or past a full slot in native code's overflow (`bump`). */
	holdText(at: number): void {
		const { holds, slot } = this.#entryCount(at);
		this.#holdSlot(at, holds, slot);
	}

	#holdSlot(at: number, holds: Uint16Array, slot: number): void {
		const held = holds[slot]!;
		if ((held & SLOT_SATURATED) === SLOT_SATURATED) this.#bump(at);
		else holds[slot] = held + 1;
	}

	/** Gives back one hold of the pool entry at `at`: through native code while its slot is full, which takes it from the overflow first; else in place, where the last retires the entry, its slot cleared and one fewer entry live, and native code then forgets its pool key, for a chunk it wrote, and frees a sealed chunk left with none live. */
	#dropText(at: number): void {
		const { cells, holds, slot } = this.#entryCount(at);
		const held = holds[slot]!;
		const count = held & SLOT_SATURATED;
		if (count === 1) throw new Error(`the pool entry at ${at} is held by none`);
		if (count === SLOT_SATURATED) {
			this.#release(at, this.format.held.text, true);
			return;
		}
		if (count > 2) {
			holds[slot] = held - 1;
			return;
		}
		holds[slot] = 0;
		const chunk = chunkOf(at, this.format);
		cells[LIVE_WORD] = cells[LIVE_WORD]! - 1;
		if (!this.#bytes.has(chunk) || cells[LIVE_WORD] === 0) this.#release(at, this.format.held.text | this.format.held.dropped, true);
	}

	/** The words of the meta of the string chunk the pool entry at `at` lies in, its count slots, and the entry's slot. */
	#entryCount(at: number): { readonly cells: Uint32Array; readonly holds: Uint16Array; readonly slot: number } {
		const chunk = chunkOf(at, this.format);
		const cells = this.#bytes.has(chunk) ? this.#cells[chunk] : this.#parsedSourceMeta(chunk);
		const holds = this.#holds[chunk];
		const byte = wordOf(at, this.format);
		if (cells === undefined || holds === undefined || !startsAt(holds, byte)) throw new Error(`no live pool entry starts at ${at}`);
		return { cells, holds, slot: byte >>> 3 };
	}

	/** The words of the meta of the string chunk `chunk` native code wrote parsed sources into, opened with its count slots at its first use; `undefined` for any other chunk. */
	#parsedSourceMeta(chunk: number): Uint32Array | undefined {
		const read = this.#parsedSources(chunk);
		if (read === undefined || read.length === 0) return undefined;
		const cells = (this.#cells[chunk] ??= metaWords(read));
		this.#holds[chunk] ??= entryHolds(read, cells);
		return cells;
	}

	/** Whether the pool entry at `at` in a builder's string chunk is live: its chunk is, and its slot says an entry starts there. */
	#liveEntry(at: number): boolean {
		const chunk = chunkOf(at, this.format);
		const holds = this.#holds[chunk];
		return this.#bytes.has(chunk) && holds !== undefined && startsAt(holds, wordOf(at, this.format));
	}

	/** Drops what the cell `cell` held of what it names, a run for a list's cell: a TextRef is freed (`#freeTextRef`); the native release frees a record or run that leaves unheld. */
	dropCell(cell: number, list: boolean): void {
		if (cell === 0) return;
		const at = cell >>> 2;
		if (chunkOf(at, this.format) === 0) return;
		if (this.textRefs(at) !== undefined) return this.#freeTextRef(at);
		this.drop(at, list ? this.format.held.run : this.format.held.record);
	}

	/** Frees the TextRef at `at`, which the one cell that named it names no more: what is cached by its address first, then its start cleared and one fewer live, then its entry's hold given back. Native code frees a sealed chunk left with none live. */
	#freeTextRef(at: number): void {
		const chunk = chunkOf(at, this.format);
		const { refs } = this.#textRefChunk(chunk, at);
		const cells = this.#cells[chunk]!;
		const word = wordOf(at, this.format);
		if (!hasBit(cells, TEXT_REF_BITS_WORD, word)) throw new Error(`no live TextRef starts at ${at}`);
		this.#textRefAt[chunk]?.delete(at);
		const starts = TEXT_REF_BITS_WORD + (word >>> 5);
		cells[starts] = cells[starts]! & ~(1 << (word & 31));
		cells[LIVE_WORD] = cells[LIVE_WORD]! - 1;
		if (cells[LIVE_WORD] === 0) this.#release(at, this.format.held.text | this.format.held.dropped, true);
		this.#dropText(refs[word + 1]!);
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

	draft(kind: number, words: number, copyOf?: number, kept?: Readonly<Record<number, unknown>>, live?: number): BuiltDraft {
		const { data, base, at } = this.#mint(words);
		data[base] = this.header(kind);
		return { data, base, at, words, copyOf, live, kept, patched: undefined, placedSides: undefined, start: undefined, holds: false, keeps: false, claim: undefined };
	}

	copy(source: object, kind: number, holds = false, changed = false): BuiltDraft {
		const ref = arenaRefOf(source);
		if (ref?.at === undefined || ref.arena !== this) throw new Error(`a $with of a kind ${kind} record copies a record of its own engine, not ${foreignValue(source)}`);
		const found = (source as RecordHandle).$type;
		if (found !== kind) throw new Error(`a $with of a kind ${kind} record was handed a record of kind ${found}`);
		const { at } = ref;
		const node = source as RecordHandle;
		const rewrites = node === this.#rewritten;
		const survives = rewrites && !this.#repeated && this.#isGiven(node);
		const over = survives && !this.parsed(at) ? node : undefined;
		const record = this.#copyOf(at, kind, cacheOf(node), over);
		const under = over === undefined ? 0 : this.#sideUnder(at);
		const base = this.#baseFor(record, at);
		const renewed = over === undefined || (changed && this.#spanIn(under)?.kept === true);
		record.data[record.base + 1] = renewed ? this.#sideOf({ ...this.#builtSideOf(at), base, ...(changed ? undefined : this.#keptText(at)) }) : under;
		const moves = rewrites && !survives && this.#movable(node) !== undefined;
		if (moves || (rewrites && !survives && this.#placedHere(node))) record.claim = this.#claim(node, this.#startIn(record));
		if (moves) this.#sharedAt.push(record.at);
		record.keeps = holds || survives;
		record.holds = record.keeps || moves;
		return record;
	}

	#copyOf(from: number, kind: number, kept?: Readonly<Record<number, unknown>>, over?: RecordHandle): BuiltDraft {
		const record = this.draft(kind, this.#widthOf(kind), from, kept, over === undefined ? undefined : from);
		if (over !== undefined) this.#pair(record, over);
		this.#copyCells(record, from, kind, over === undefined ? this.#heldCell : sameCell);
		return record;
	}

	#pair(record: BuiltDraft, { $link: link, $cellWord: word = OWN_LINK, $item: item = -1 }: RecordHandle): void {
		this.#pairOf.set(record.at, this.#pairs.length);
		this.#pairs.push(record);
		this.#pairSites.push(word === OWN_LINK || link == null ? 0 : link.at, word, item);
		this.#pairLinks.push(word === OWN_LINK || link == null ? null : link);
	}

	readonly #heldCell = (cell: number): number => this.holdCell(cell);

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
		const written = side.flanks !== undefined && this.#writtenRow(this.#replacedOf(this.readOf(at), at), at, 0, 'inner') !== undefined;
		return written ? { ...side, flanks: undefined } : side;
	}

	flanksAt(at: number): number | undefined {
		return this.#builtSideOf(at).flanks;
	}

	setFlanks(at: number, flanks: number | undefined): void {
		const side = this.#builtSideOf(at);
		if (side.flanks !== flanks) this.#setUnder(at, { ...side, flanks });
	}

	#sideOf(side: BuiltSide): number {
		if (side.base !== undefined) {
			this.holdText(side.base.entry);
			this.#holdMore(side.base.table);
		}
		const words = builtSideWords(side, this.format);
		return words[0] === 0 ? 0 : this.push(words, 1);
	}

	storedSeparatorAt(at: number): number | undefined {
		return storedSeparatorIn(this.#builtSideOf(at), this.format);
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

	/** The live pool entry of `text` in a string chunk builders append to, interned by its text alone: its length in bytes, a word, then its UTF-8 bytes, padded to a word and to two words at least. A new entry is placed live and held by none. */
	entry(text: string): number {
		const known = this.#pool.get(text);
		if (known !== undefined) {
			if (this.#liveEntry(known)) return known;
			this.#pool.delete(text);
		}
		const head = this.format.sourceEntry.headBytes;
		const tail = this.#bytes.tail();
		const inPlace = tail === undefined || text.length === 0 ? undefined : encodedInto(text, tail.data, tail.word + head);
		const bytes = inPlace === undefined ? encoder.encode(text) : undefined;
		const length = inPlace ?? bytes!.length;
		const size = Math.max((head + length + 3) & ~3, ENTRY_MIN_BYTES);
		const target = bytes === undefined ? this.#bytes.claimTail(size) : this.#bytes.alloc(size);
		if (bytes !== undefined) target.data.set(bytes, target.word + head);
		this.#heads[target.chunk]![target.word >>> 2] = length;
		this.#holds[target.chunk]![target.word >>> 3] = (target.word & 4 ? SECOND_WORD : 0) | 1;
		const cells = this.#cells[target.chunk]!;
		cells[LIVE_WORD] = cells[LIVE_WORD]! + 1;
		const at = addressOf(target.chunk, target.word, this.format);
		this.#pool.set(text, at);
		(this.#poolTexts[target.chunk] ??= []).push(text);
		return at;
	}

	/** A new whole TextRef of `kind` naming the pool entry of `text`, holding the entry once, for the one cell that is to name it: one per placement, never shared. */
	textRef(kind: number, text: string): number {
		const { lengthBits, whole } = this.format.textRef;
		const most = 2 ** (32 - lengthBits) - 1;
		if (checkedKindId(kind) > most) throw new RangeError(`a TextRef's head holds a kind up to ${most}, not ${kind}`);
		const chunk = this.#refs.room(2);
		const word = this.#refs.take(chunk, 2);
		const entry = this.#heldEntry(text);
		const data = this.#refs.chunks[chunk]!;
		data[word] = (kind * 2 ** lengthBits + whole) >>> 0;
		data[word + 1] = entry;
		return this.#placedTextRef(chunk, word);
	}

	/** The pool entry of `text` (`entry`), held once more: one already live takes the hold in its slot, or past a full slot in native code's overflow (`bump`). */
	#heldEntry(text: string): number {
		const known = this.#pool.get(text);
		if (known !== undefined && this.#liveEntry(known)) {
			const holds = this.#holds[chunkOf(known, this.format)]!;
			this.#holdSlot(known, holds, wordOf(known, this.format) >>> 3);
			return known;
		}
		const made = this.entry(text);
		this.holdText(made);
		return made;
	}

	/** A new TextRef over what the TextRef at `textRef` names, of `kind`, or of its own kind with none: its words copied and its head's kind replaced, holding its entry once, for the one cell that is to name it. */
	#copyTextRef(textRef: number, kind?: number): number {
		const { lengthBits } = this.format.textRef;
		const most = 2 ** (32 - lengthBits) - 1;
		if (kind !== undefined && checkedKindId(kind) > most) throw new RangeError(`a TextRef's head holds a kind up to ${most}, not ${kind}`);
		const word = wordOf(textRef, this.format);
		const length = textRefWords(this.#textRefChunk(chunkOf(textRef, this.format), textRef).refs[word]!, this.format);
		const target = this.#refs.alloc(length);
		const { refs } = this.#textRefChunk(chunkOf(textRef, this.format), textRef);
		for (let n = 1; n < length; n++) target.data[target.word + n] = refs[word + n]!;
		target.data[target.word] = kind === undefined ? refs[word]! : (kind * 2 ** lengthBits + (refs[word]! & (2 ** lengthBits - 1))) >>> 0;
		this.holdText(refs[word + 1]!);
		return this.#placedTextRef(target.chunk, target.word);
	}

	/** The TextRef just written at `word` of the chunk `chunk`, its entry already held: live in its chunk from here on. */
	#placedTextRef(chunk: number, word: number): number {
		const cells = this.#cells[chunk]!;
		const starts = TEXT_REF_BITS_WORD + (word >>> 5);
		cells[starts] = cells[starts]! | (1 << (word & 31));
		cells[LIVE_WORD] = cells[LIVE_WORD]! + 1;
		return addressOf(chunk, word, this.format);
	}

	refuseOtherLanguage(literal: LeafLiteral): void {
		const from = literal[HANDLE]?.current;
		const own = this.#handle.current;
		if (from !== undefined && !sameLanguage(from, own)) throw new Error(`a ${own.language.name} built record takes only ${own.language.name} leaves, not a ${from.language.name} one of kind ${literal.$type}`);
	}

	/** A new TextRef of `kind` for a placement of the built leaf whose text is `text`: a copy of the TextRef its holder names while that one is live, else one over its text. */
	placeTextRef(kind: number, text: BuiltText): number {
		return this.#live(text) ? this.#copyTextRef(text.at, kind) : this.textRef(kind, this.textOfBuilt(text));
	}

	/** `use`'s answer, given a TextRef of `kind` over the built leaf text `text` for the length of the call: the one its holder names while that one is live and of `kind`, else a new one, freed once `use` returns. */
	withLeafTextRef<T>(kind: number, text: BuiltText, use: (textRef: number) => T): T {
		this.#crossReleases();
		if (this.#live(text) && this.textRefFields(text.at).kind === kind) return use(text.at);
		const own = this.placeTextRef(kind, text);
		try {
			return use(own);
		} finally {
			this.#freeTextRef(own);
		}
	}

	#live(text: BuiltText): boolean {
		const chunk = chunkOf(text.at, this.format);
		const held = this.#textRefChunks[chunk];
		return held !== undefined && held.refs === text.data && held.refs.length !== 0 && hasBit(this.#cells[chunk]!, TEXT_REF_BITS_WORD, wordOf(text.at, this.format));
	}

	/** The built text of the live TextRef at `at`, a builder's or native's: its address, its text, and its chunk's words. */
	textRefAt(at: number): BuiltText {
		const chunk = chunkOf(at, this.format);
		const known = this.#textRefAt[chunk]?.get(at);
		if (known !== undefined && this.#live(known)) return known;
		const refs = this.textRefs(at);
		if (refs === undefined) throw new Error(`a built cell names no TextRef at ${at}`);
		const word = wordOf(at, this.format);
		if (!hasBit(this.#cells[chunk]!, TEXT_REF_BITS_WORD, word)) throw new Error(`no live TextRef starts at ${at}`);
		const built: BuiltText = { at, text: this.textOfFields(decodeTextRef(refs, word, this.format), at), data: refs };
		(this.#textRefAt[chunk] ??= new Map()).set(at, built);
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

	/** What the TextRef at `textRef` holds: its kind, its pool entry, and the slice of it that it names, if any. */
	textRefFields(textRef: number): TextRefFields {
		return decodeTextRef(this.#textRefChunk(chunkOf(textRef, this.format), textRef).refs, wordOf(textRef, this.format), this.format);
	}

	/** The bytes the leaf whose TextRef at `textRef`, named by a cell of the read's record at `holder`, holds `fields` took in its source: its slice of the source, or, inside a comment, its position. */
	leafSpan(holder: number, textRef: number, { offset, length }: TextRefFields = this.textRefFields(textRef)): ByteSpan {
		return length === undefined ? this.#positionOf(this.readOf(holder), textRef) : { start: offset, end: offset + length };
	}

	/** Whether the cell at `word` and `item` of the read's record at `holder` names the record's own node, as its side record says. */
	namesOwnNode(holder: number, word: number, item: number): boolean {
		const site = this.#ownSite(holder);
		return site !== undefined && site[0] === word && site[1] === item;
	}

	/** The site of the cell that names the read's record at `holder`'s own node, as its side record says; `undefined` when no cell names it. */
	#ownSite(holder: number): CellSite | undefined {
		return this.#ownSiteUnder(this.#sideUnder(holder));
	}

	#ownSiteUnder(side: number): CellSite | undefined {
		return side === 0 ? undefined : decodeSideAtSite(this.words(side, 1), wordOf(side, this.format), this.format);
	}

	/**
	 * A new TextRef of `kind` over the text of the node at `site` of the parsed record at `holder`, or with no site at the site of the record's own node, for the cell at `word` and `item` of the drafted `record` that is to name it: a copy of the cell's own TextRef, its kind replaced (`#copyTextRef`). Each side the node holds, the record's own for its own node, is kept on `record` for that site (`view`).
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
		const ownNode = own !== undefined && own[0] === at[0] && own[1] === at[1];
		if (ownNode && holder === record.copyOf) return this.#copyTextRef(cell.text, kind);
		const packed = packedSite(ownNode ? undefined : at, this.format.nodeId);
		const replaced = (facts.replaced ??= this.#replacedOf(this.#readUnder(holder, facts.under), holder));
		const header = ownNode ? this.words(holder, 1)[wordOf(holder, this.format)]! : undefined;
		for (const side of SITE_SIDE_NAMES) {
			const row = this.#writtenRow(replaced, holder, packed, side) ?? (ownNode ? rows?.[side] : this.#siteRowNear(facts, siteKey(at[0], at[1], side, this.format)!));
			this.#placeSide(record, word, item, side, row, this.#sideCells(row, header, side));
		}
		return this.#copyTextRef(cell.text, kind);
	}

	placeLeafSides(record: BuiltDraft, word: number, item: number, leaf: LeafSite): void {
		const [holder, from, at] = siteOf(leaf);
		const held = this.#sideWordOf(holder!);
		if (held === 0) return;
		for (const side of SITE_SIDE_NAMES) {
			const row = sideSiteRow(this, held, siteKey(from!, at!, side, this.format)!);
			this.#placeSide(record, word, item, side, row, this.#sideCells(row, undefined, side));
		}
	}

	#placeSide(record: BuiltDraft, word: number, item: number, side: 'leading' | 'trailing', row: number | undefined, cells: ArrayLike<number> | undefined): void {
		if (cells !== undefined && cells.length > 0) (record.placedSides ??= []).push({ key: siteKey(word, item, side, this.format)!, cells: Array.from(cells), row });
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
		if (side === 'inner') this.setFlanks(at, undefined);
		this.#setRow(at, side, this.#uncodedRow(at, side, kept));
		this.#placeEntries(kept, holder, this.#sideStep(at, side));
	}

	/** `side` of the node a parse left that `key` names, the record at `node` or its cell at the packed `site`, replaced with `entries`: an entry of its read's list of replaced ranges whose row holds them whole, at the byte the side starts at in the source (`#sideOffset`), in place of the entry it held for the side. A list that held an entry for the side is written over, its row too where it can be (`#placeRowOver`), and a row it no longer names given back; any other list is written anew, the rows it keeps moved to it, and the old one given back. A cell's inner side is refused unless empty. */
	#writeReplaced(key: number, node: number, site: number, side: TriviaSideName, entries: readonly WireNode[], read: ReadIdentity | undefined, holder: object | undefined): void {
		if (side === 'inner' && site !== 0) {
			if (entries.length > 0) throw new Error(NO_INSIDE);
			return;
		}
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
		const entered = this.#keptEntries(entries, this.#heldOrPlaced(old?.row, this.#placedRow(this.#sideWordOf(node), site, side)));
		this.#placeEntries(entered, holder, this.#sideStep(key, side));
		const cells = entered.map((entry) => entry.cell);
		const kept = ranges.filter((_, n) => n !== at);
		const row = this.#placeRowOver(NO_REFS, old?.row, cells);
		const words = this.#replacedWords([...kept, { node, site, side: code, offset, row }]);
		if (old !== undefined) {
			this.#chunk(list >>> 2, words.length).set(words, wordOf(list >>> 2, this.format));
			if (old.row !== 0 && old.row !== row) this.drop(old.row >>> 2, this.format.held.run);
			return;
		}
		this.#chunk(directory, 2)[start + 1] = builtCell(this.push(words, 1));
		if (list === 0) return;
		const { run, len } = decodeListCell(this, list);
		const { entryWords } = this.format.sideReplaced;
		const moved = this.#chunk(run, len * entryWords);
		const first = wordOf(run, this.format);
		for (let at = first; at < first + len * entryWords; at += entryWords) moved[at + 3] = 0;
		this.drop(list >>> 2, this.format.held.replaced, false);
	}

	/** Where `side` of the node a parse left that `key` names starts in its source: a trailing side where the node ends; a leading or inner side where the first record its parse placed there starts, else where the node starts. */
	#sideOffset(key: number, node: number, site: number, side: TriviaSideName, read: ReadIdentity | undefined): number {
		const span = site === 0 ? this.recordSpan(node) : this.#siteSpan(key, node, site, read);
		if (side === 'trailing') return span.end;
		const placed = this.#placedRow(this.#sideWordOf(node), site, side);
		const first = placed === undefined || placed === 0 ? undefined : this.#rowEntries(placed).find((entry) => (entry as { readonly $record?: number }).$record !== undefined);
		return first === undefined ? span.start : this.recordSpan((first as { readonly $record: number }).$record).start;
	}

	/** The bytes of the node at the packed `site` of the record a parse left at `node`: a leaf's from its cell, a unit's, which its cell keeps no span of, from the source (`unitSpan`). */
	#siteSpan(key: number, node: number, site: number, read: ReadIdentity | undefined): ByteSpan {
		const [word, item] = unpackedSite(site, this.format.nodeId);
		const cell = this.#cellAt(node, this.#cellPlace(this.kindAt(node), word), item);
		if (cell?.form === 'unit') return this.#unitSpan(key, read);
		if (cell?.form === 'leaf') return this.leafSpan(node, cell.text);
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

	/** The built record at `at` holds `written`, each the row of the site its key names, in place of each site row `replaces` names: each row written over the old one at the same site where that is the record's own (`#placeRowOver`), and the side record of rows written over (`#writeOver`). */
	#writeSites(at: number, written: readonly { readonly key: number; readonly cells: readonly number[] }[], replaces: (key: number) => boolean): void {
		this.#noteUnits(at, written, replaces);
		const side = this.#sideWordOf(at);
		const old = decodeSideRows(this, side);
		const rows = editableRows(old);
		const replaced = new Map(old === undefined ? [] : old.sites.filter(([key]) => replaces(key)));
		rows.sites = rows.sites.filter(([key]) => !replaced.has(key));
		const borrowed = this.#borrowedBy(at);
		for (const { key, cells } of written) setRowAt(rows, key, this.#placeRowOver(borrowed, old === undefined ? undefined : rowAt(old, key), cells));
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
		const pair = node === undefined || this.#pairOf.size === 0 ? undefined : this.#pairOf.get(at);
		if (pair !== undefined) {
			const { live } = this.#pairs[pair]!;
			this.hold(live!);
			return { cell: builtCell(live!), counted: true, paired: node };
		}
		if (node !== undefined && this.#take(node)) return { cell: builtCell(at), counted: true, taken: node };
		this.refuseReleased(at);
		return { cell: this.#cellCopy(builtCell(at), copies), counted: true, claimed: node !== undefined && this.#placedHere(node) ? node : undefined };
	};

	#heldOrPlaced(replaced: number | undefined, staying = 0): (entry: KeptRecord, copies: RecordCopy[]) => KeptEntry {
		if ((replaced === undefined || replaced === 0) && staying === 0) return this.#placedRecord;
		const moves = new Set(Array.from(this.#rowCells(replaced ?? 0), (cell) => cell >>> 2));
		const held = new Set(Array.from(this.#rowCells(staying), (cell) => cell >>> 2));
		return (entry, copies) => {
			if (moves.delete(entry.at)) return { cell: builtCell(entry.at), counted: false };
			const pair = entry.node === undefined || this.#pairOf.size === 0 ? undefined : this.#pairOf.get(entry.at);
			const live = pair === undefined ? undefined : this.#pairs[pair]!.live!;
			if (live !== undefined && moves.delete(live)) return { cell: builtCell(live), counted: false, paired: entry.node };
			return held.delete(entry.at) ? this.#heldRecord(entry) : this.#placedRecord(entry, copies);
		};
	}

	#placeEntries(kept: readonly KeptEntry[], holder: object | undefined, step: number): void {
		for (const [item, { cell, taken, claimed, paired }] of kept.entries()) {
			if (taken === undefined && claimed === undefined && paired === undefined) continue;
			const link = this.sideLink(holder === undefined ? null : linkUnder(holder, this), cell >>> 2) ?? OUTSIDE_ARENA.link!;
			const word = link === OUTSIDE_ARENA.link ? NO_STEP : step;
			if (taken !== undefined) this.#placeAt(taken, link, word, item);
			else if (paired !== undefined) this.#linkUnder(paired, link, word, item);
			else this.#claim(claimed!, this.#placeOf(cell >>> 2, link, word, item));
		}
	}

	readonly #heldRecord = ({ at }: KeptRecord): KeptEntry => {
		this.hold(at);
		return { cell: builtCell(at), counted: true };
	};

	#textCell(kind: number, text: string): number {
		return builtCell(this.textRef(kind, text));
	}

	#cellCopy(cell: number, copies: RecordCopy[], keeps = false): number {
		const held = decodeCell(this, cell);
		if (held.form === 'absent' || held.form === 'unit') return cell;
		const edges = cell & 3;
		if (held.form === 'child') {
			const { kind, at } = held;
			if (kind === ERROR_KIND_ID || this.writtenPlaces(kind) === undefined) return this.#textCell(kind, this.readText(at, this.recordSpan(at))) + edges;
			if (keeps && !this.parsed(at)) {
				this.hold(at);
				return cell;
			}
			const record = this.#place(this.#widthOf(kind), 1);
			record.data[record.base] = this.header(kind);
			copies.push({ record, from: at, kind });
			return builtCell(record.at, edges);
		}
		const fields = this.textRefFields(held.text);
		if (fields.length !== undefined) return this.#textCell(fields.kind, this.textOfFields(fields, held.text)) + edges;
		return builtCell(this.#copyTextRef(held.text), edges);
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
			record.data[record.base + 1] = this.#sideOf({ ...side, base: side.base && this.#baseWith(record.at, side.base, this.#rowsOf(from, side.base).copy()), flanks: undefined, ...this.#keptText(from) });
			const { layout, rows } = this.#sidesAt(from);
			this.#copyRows(rows, copies);
			this.#placeSides(record, layout, rows);
		}
		if (this.#scopes === 0) this.#closeTable();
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

	/** The record at `holder` holds `cells` as the row of `slot`, its own side's or the site's whose key it is, or none, its old row written over where that is its own (`#placeRowOver`) and its side record of rows written over (`#writeOver`). */
	#setRow(holder: number, slot: TriviaSideName | number, cells: readonly number[] | undefined): void {
		this.#noteSide(holder, slot, cells === undefined || cells.length === 0);
		const side = this.#sideWordOf(holder);
		const old = decodeSideRows(this, side);
		const rows = editableRows(old);
		const row = this.#placeRowOver(this.#borrowedBy(holder), old === undefined ? undefined : rowAt(old, slot), cells ?? NO_WORDS);
		setRowAt(rows, slot, cells === undefined ? undefined : row);
		this.#writeOver(holder, side, old, rows);
	}

	/** The row of `cells` as a run, written over the run the list cell `old` names when that is not among `borrowed`, the entries of a live record's side its staged copy names, and holds at least as many items, the counts of the items it no longer names given back; else placed anew, held once, the items it takes over cleared from the old run. The empty row is 0. */
	#placeRowOver(borrowed: ReadonlySet<number>, old: number | undefined, cells: readonly number[]): number {
		if (old !== undefined && old !== 0 && !borrowed.has(old >>> 2)) {
			const at = old >>> 2;
			const start = wordOf(at, this.format);
			const len = this.words(at, 1)[start]!;
			const run = this.#chunk(at, len + 1);
			if (cells.length > 0 && len >= cells.length) {
				for (let n = 1; n <= len; n++) {
					const item = run[start + n]!;
					if (!cells.includes(item) && !borrowed.has(item >>> 2)) this.dropCell(item, false);
				}
				run[start] = cells.length;
				run.set(cells, start + 1);
				return old;
			}
			for (let n = 1; n <= len; n++) if (cells.includes(run[start + n]!)) run[start + n] = 0;
		}
		if (cells.length === 0) return 0;
		const run = this.run(cells.length);
		run.data.set(cells, run.base + 1);
		return builtCell(run.at);
	}

	/** The record at `at`, whose side word names `side` with the rows `old`, holds `rows`, each row new to it placed and held once. A side record of rows names the one it was written over. One of the same fields is written in place and the rows it no longer names dropped. Any other is written anew: the rows it keeps and the one under it move to the new one with their counts, and the old one is given back with what is left in it (`#dropSide`); with nothing left, its release frees only its own words and does not move the release count (`releaseCount`). What a staged copy borrows of its live record's side is neither written over nor given back (`#borrowedBy`). */
	#writeOver(at: number, side: number, old: SideRows | undefined, rows: EditableRows): void {
		rows.next = old === undefined ? side : old.next;
		if (old === undefined) {
			if (holdsRows(rows)) this.#setSideWord(at, this.push(this.#rowWords(rows), 1));
			return;
		}
		const borrowed = this.#borrowedBy(at);
		const words = holdsRows(rows) ? this.#rowWords(rows) : undefined;
		if (words !== undefined && !borrowed.has(side) && words.length === this.#rowWords(old).length && old.sites.length === rows.sites.length && old.sites.every(([key], n) => rows.sites[n]![0] === key) && TRIVIA_SIDES.every((name) => (old[name] === undefined) === (rows[name] === undefined))) {
			this.#chunk(side, words.length).set(words, wordOf(side, this.format));
			const was = rowCells(old);
			const now = rowCells(rows);
			for (let n = 0; n < was.length; n++) if (was[n] !== now[n]) this.#dropRow(was[n]!, borrowed);
			return;
		}
		this.#setSideWord(at, words === undefined ? rows.next : this.push(words, 1));
		this.#dropSide(side, this.#sideWordOf(at), borrowed);
	}

	#dropRow(cell: number, borrowed: ReadonlySet<number>): void {
		if (cell === 0 || borrowed.has(cell >>> 2)) return;
		if (borrowed.size > 0) this.#clearItems(cell, borrowed, this.#writeNow);
		this.drop(cell >>> 2, this.format.held.run);
	}

	#dropSide(side: number, kept: number, borrowed: ReadonlySet<number>): void {
		if (side === 0 || side === kept || borrowed.has(side)) return;
		if (this.#clearIn(side, this.#sideRefs(kept, new Set(borrowed)), this.#writeNow)) this.drop(side, this.format.held.side, !this.#isCleared(side));
	}

	#isCleared(side: number): boolean {
		const rows = decodeSideRows(this, side);
		return rows !== undefined && rows.next === 0 && rowCells(rows).every((cell) => cell === 0);
	}

	#borrowedBy(at: number): ReadonlySet<number> {
		const pair = this.#pairOf.size === 0 ? undefined : this.#pairOf.get(at);
		return pair === undefined ? NO_REFS : this.#sideRefs(this.#sideWordOf(this.#pairs[pair]!.live!));
	}

	#sideRefs(side: number, into = new Set<number>()): Set<number> {
		if (side === 0) return into;
		into.add(side);
		const rows = decodeSideRows(this, side);
		if (rows === undefined) return into;
		if (rows.next !== 0) into.add(rows.next);
		for (const cell of rowCells(rows)) {
			if (cell === 0) continue;
			into.add(cell >>> 2);
			const items = this.#rowCells(cell);
			for (let n = 0; n < items.length; n++) if (items[n] !== 0) into.add(items[n]! >>> 2);
		}
		return into;
	}

	#clearIn(side: number, refs: ReadonlySet<number>, write: (words: WritableWords, at: number, value: number) => void): boolean {
		if (refs.has(side)) return false;
		const old = decodeSideRows(this, side);
		if (old === undefined) return true;
		const kept = (cell: number | undefined): number | undefined => {
			if (cell === undefined || cell === 0) return cell;
			if (refs.has(cell >>> 2)) return 0;
			this.#clearItems(cell, refs, write);
			return cell;
		};
		const words = this.#rowWords({ next: refs.has(old.next) ? 0 : old.next, leading: kept(old.leading), trailing: kept(old.trailing), inner: kept(old.inner), sites: old.sites.map(([key, cell]) => [key, kept(cell)!] as const) });
		const held = this.#chunk(side, words.length);
		const start = wordOf(side, this.format);
		for (let n = 0; n < words.length; n++) if (held[start + n] !== words[n]) write(held, start + n, words[n]!);
		return true;
	}

	#clearItems(cell: number, refs: ReadonlySet<number>, write: (words: WritableWords, at: number, value: number) => void): void {
		const run = cell >>> 2;
		const start = wordOf(run, this.format);
		const items = this.#chunk(run, this.words(run, 1)[start]! + 1);
		for (let n = start + 1; n <= start + items[start]!; n++) if (items[n] !== 0 && refs.has(items[n]! >>> 2)) write(items, n, 0);
	}

	#unshare(words: WritableWords, index: number, kept: number, write: (words: WritableWords, at: number, value: number) => void): void {
		const side = words[index]!;
		if (side !== 0 && (side === kept || !this.#clearIn(side, this.#sideRefs(kept), write))) write(words, index, 0);
	}

	readonly #writeNow = (words: WritableWords, at: number, value: number): void => {
		words[at] = value;
	};

	readonly #noteWrite = (words: WritableWords, at: number, value: number): void => {
		this.#unshared.push([words, at, value]);
	};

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
		const kind = this.kindAt(at);
		const span = this.recordSpan(at);
		if (kind === ERROR_KIND_ID) return { $type: ERROR_KIND_ID, $text: this.readText(at, span) } as WireNode;
		return { $node: at, $span: span, $type: kind } as WireNode;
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

	census(): ArenaCensus {
		this.#crossReleases();
		const saturated = this.format.countSaturated;
		let [entries, counts, textRefs, poolEntries, holds] = [0, 0, 0, 0, 0];
		this.#words.chunks.forEach((_, chunk) => {
			if (!this.#words.has(chunk)) return;
			for (const byte of this.#tables[chunk]!.counts) {
				if ((byte & saturated) === 0) continue;
				entries++;
				counts += byte & saturated;
			}
		});
		this.#refs.chunks.forEach((_, chunk) => {
			if (this.#refs.has(chunk)) textRefs += this.#cells[chunk]![LIVE_WORD]!;
		});
		this.#bytes.chunks.forEach((_, chunk) => {
			if (!this.#bytes.has(chunk)) return;
			poolEntries += this.#cells[chunk]![LIVE_WORD]!;
			for (const slot of this.#holds[chunk]!) if ((slot & SLOT_SATURATED) !== 0) holds += (slot & SLOT_SATURATED) - 1;
		});
		return { entries, counts, textRefs, poolEntries, holds };
	}

	#view(at: number, kind: number, words: WritableWords, cache: RecordHandle['$cache'], link: Link | null, word: number, item: number): object {
		const position: RecordPosition & Pick<RecordHandle, '$words' | '$cache'> = { $type: kind, $tree: this.tree, $at: at, $_layout: undefined, $words: words, $cache: cache, $link: link, $cellWord: word, $item: item };
		return keepExemplar(this.#exemplars, this.#wrap(position, this.tree) as object);
	}

	/** The handle of the drafted `record`. Each built leaf it holds is placed at its site there, and each side of a read's leaf it names by its TextRef is held at that leaf's site there, each record it names held once more. With `word`, the handle reads `child`, what its builder stored at that word, as the slot there. */
	view(record: BuiltDraft, word?: number, child?: unknown): object {
		const kind = headerKind(record.data[record.base]!, this.format);
		if (record.copyOf !== undefined) this.#settleRows(record, record.copyOf, kind);
		if (record.copyOf !== undefined || record.placedSides !== undefined) this.#writeCarried(record, kind);
		if (record.copyOf !== undefined && !record.keeps) this.#ownChildren(record, kind);
		const cache = word === undefined || !this.#standsAt(child, record, word) ? undefined : { $link: null, [RELEASE_COUNT]: this.#releaseCount, [word]: child };
		const view = this.#view(record.at, kind, record.data, cache, record.start ?? this.#unread, OWN_LINK, -1);
		if (record.claim !== undefined) record.claim.made = view;
		return view;
	}

	/** The base slice of the drafted `record`, a copy of the record at `at`, whose table gets the ranges already replaced in it: a read's own bytes, with none, or those a changed record keeps, with its ranges. A draft of a live record has them over that record's (`BaseRows.staged`), any other copy its own. `undefined` for a record that has none, one that keeps its own text, and one of a read whose sides were replaced where they stood. */
	#baseFor(record: BuiltDraft, at: number): BaseSlice | undefined {
		const under = this.#sideUnder(at);
		if (under === 0) return undefined;
		if (this.parsed(at)) {
			const held = this.#spanIn(under);
			if (held === undefined || held.kept || (this.#sidesReplaced && this.#replacedOf(this.readOf(at)).length > 0)) return undefined;
			return this.#baseWith(record.at, { entry: held.entry, span: this.#writtenSpan(at, held.span) }, this.#standingSides(at));
		}
		const { base } = this.#builtSideIn(under);
		if (base === undefined) return undefined;
		const rows = this.#rowsOf(at, base);
		if (record.live === undefined) return this.#baseWith(record.at, base, rows.copy());
		this.#give(base.table, record.at, rows.staged());
		return base;
	}

	/** The base slice of the changed record at `holder`, over `span` of the pool entry at `entry`, with `rows` in the open edit's table. */
	#baseWith(holder: number, { entry, span }: SideSpan, rows: BaseRows): BaseSlice {
		const table = this.#openTable();
		this.#give(table, holder, rows);
		return { entry, span, table };
	}

	/** Notes that the leaf an edit gave another text at `item` of `holder`'s slot `key` holds on `sides` what stood there, which the base slice keeps. */
	keepSides(holder: object, key: string, item: number, sides: readonly OuterSide[]): void {
		const { $at: at } = holder as RecordHandle;
		const base = this.#baseIn(at);
		if (base === undefined) return;
		const site = this.#slotSite(this.kindAt(at), key, item);
		this.#changing(base.table).rowsOf(at).keepSides(site.word, site.item, sides);
	}

	/** The base slice the changed record at `at` keeps; `undefined` for any other. */
	#baseIn(at: number): BaseSlice | undefined {
		const word = this.parsed(at) ? 0 : this.#sideUnder(at);
		return word === 0 ? undefined : this.#builtSideIn(word).base;
	}

	/** Where each side of the read's record at `at`, its own and its leaves' and units', stands, for one that has comments. */
	#standingSides(at: number): BaseRows {
		const rows = new BaseRows();
		const sides = decodeSideRows(this, this.#sideWordOf(at));
		if (sides === undefined) return rows;
		const stands = (row: number | undefined, word: number, item: number, side: 'leading' | 'trailing'): void => {
			const span = row === undefined ? undefined : this.#entriesSpan(at, row);
			if (span !== undefined) rows.stand(word, item, side, span);
		};
		stands(sides.leading, 0, 0, 'leading');
		stands(sides.trailing, 0, 0, 'trailing');
		for (const [key, row] of sides.sites) {
			const { word, item, side } = siteOfKey(key, this.format);
			stands(row, word, item, side);
		}
		return rows;
	}

	/** The bytes the template of the read's record at `at`, over `span`, writes: `span`, with the comments past its ends that the items at its edges hold. */
	#writtenSpan(at: number, span: ByteSpan): ByteSpan {
		const { start, end } = span;
		return { start: Math.min(start, this.#writtenEdge(at, span, 'leading') ?? start), end: Math.max(end, this.#writtenEdge(at, span, 'trailing') ?? end) };
	}

	/** Where the comments an item at the edge on `side` of the read's record at `at`, over `span`, holds there start or end; `undefined` with none. */
	#writtenEdge(at: number, span: ByteSpan, side: 'leading' | 'trailing'): number | undefined {
		const edge = side === 'leading' ? 'start' : 'end';
		const kind = this.kindAt(at);
		const words = this.words(at, this.#widthOf(kind));
		const start = wordOf(at, this.format);
		for (const place of this.writtenPlaces(kind) ?? []) {
			if (!isCellPlace(place)) continue;
			const [word, run] = place;
			const items = run ? this.#rowCells(words[start + word]!) : undefined;
			const item = items === undefined || side === 'leading' ? 0 : items.length - 1;
			const held = decodeCell(this, items === undefined ? words[start + word]! : (items[item] ?? 0));
			if (held.form === 'absent') continue;
			const child = held.form === 'child' ? held.at : undefined;
			const over = child !== undefined ? this.#spanIn(this.#sideUnder(child))?.span : held.form === 'leaf' ? this.#textSpan(held.text) : span;
			if (over === undefined || over[edge] !== span[edge] || over.start === over.end) continue;
			const own = this.#entriesSpan(at, this.#placedRow(this.#sideWordOf(child ?? at), child === undefined ? packedSite([word, item], this.format.nodeId) : 0, side) ?? 0);
			if (own !== undefined && (held.form !== 'unit' || !isWithin(own, span))) return own[edge];
			if (held.form !== 'unit') return child === undefined ? undefined : this.#writtenEdge(child, over, side);
		}
		return undefined;
	}

	#textSpan(text: number): ByteSpan | undefined {
		const { offset, length } = this.textRefFields(text);
		return length === undefined ? undefined : { start: offset, end: offset + length };
	}

	/** Notes the ranges of its base slice that the edit replaced for the drafted `record`, a copy of the one at `from`: its slice ends at them where it lost a flank. */
	#settleRows(record: BuiltDraft, from: number, kind: number): void {
		const word = record.data[record.base + 1]!;
		if (word === 0) return;
		const side = this.#builtSideIn(word);
		const { base } = side;
		if (base === undefined) return;
		const rows = this.#rowsOf(record.at, base);
		const lost = lostFlanks(this.flanksAt(from), side.flanks);
		const noted = lost.includes(true) ? { span: undefined } : undefined;
		if (!rows.whole && !this.#noteCells(record, from, kind, base, rows, noted)) rows.layAnew(base.span);
		if (noted === undefined || rows.whole) return;
		const span = withoutEnds(base.span, lost, noted);
		if (isSameSpan(span, base.span)) return;
		record.data[record.base + 1] = this.#sideOf({ ...side, base: { ...base, span } });
		if (record.live === undefined || word !== sideUnderRows(this, this.#sideWordOf(record.live))) this.drop(word, this.format.held.side);
	}

	#builtSideIn(word: number): BuiltSide {
		return decodeBuiltSide(this.words(word, 1), wordOf(word, this.format), this.format);
	}

	/** Notes in `rows` each value of `record`, a copy of the record at `from`, that the edit set; false where a value's range can't be told, or where more than the values changed. */
	#noteCells({ data, base: start, patched }: BuiltDraft, from: number, kind: number, base: BaseSlice, rows: BaseRows, noted: NotedRange | undefined): boolean {
		const words = this.words(from, this.#widthOf(kind));
		const old = wordOf(from, this.format);
		for (const place of this.placesOf(kind)) {
			const [word] = place;
			if (word === 'side') continue;
			const [was, is] = [words[old + word]!, data[start + word]!];
			if (was === is) continue;
			if (!isCellPlace(place)) return false;
			const [given] = patched?.findLast(([at]) => at === word)?.slice(1) ?? [];
			if (!place[1]) {
				if (!this.#noteCell(from, word, 0, was, is, base, rows, noted)) return false;
				continue;
			}
			const [before, after] = [this.#rowCells(was), this.#rowCells(is)];
			if (before.length !== after.length) return false;
			if (given instanceof ListChange) {
				let at = 0;
				for (const piece of given.pieces) {
					if (isKeptRun(piece)) {
						if (piece.start !== at) return false;
						at += piece.length;
						continue;
					}
					for (let n = 0; n < piece.length; n++, at++) if (!this.#noteCell(from, word, at, before[at]!, after[at]!, base, rows, noted)) return false;
				}
				continue;
			}
			for (let at = 0; at < before.length; at++) if (!this.#noteCell(from, word, at, before[at]!, after[at]!, base, rows, noted)) return false;
		}
		return true;
	}

	/** Notes in `rows` that the value at `word` and `item` of the record at `from` went from the cell `was` to `is` (`BaseRows.noteValue`). */
	#noteCell(from: number, word: number, item: number, was: number, is: number, base: BaseSlice, rows: BaseRows, noted: NotedRange | undefined): boolean {
		if (was === is) return true;
		const [old, now] = [decodeCell(this, was), decodeCell(this, is)];
		if (old.form === 'text' && this.#isSameEntry(was, is)) return true;
		if ((old.form !== 'child' && old.form !== 'leaf') || now.form === 'absent') return false;
		const former = { leaf: old.form === 'leaf', kind: old.kind, over: this.#sliceAt(old, base), own: () => (old.form === 'child' && this.parsed(old.at) ? this.#spanIn(this.#sideUnder(old.at))?.span : undefined), stood: () => this.#positionIn(from, old), sides: () => (old.form === 'child' ? this.#sidesOf(old.at) : undefined) };
		return rows.noteValue(word, item, former, { leaf: now.form !== 'child', kind: now.form === 'text' ? undefined : now.kind, over: this.#sliceAt(now, base) }, base.span, noted);
	}

	/** Where the sides of the record at `at` stand, or the ranges that replaced them; `undefined` for a changed record that keeps no base slice. */
	#sidesOf(at: number): BaseRows | undefined {
		if (this.parsed(at)) return this.#standingSides(at);
		const base = this.#baseIn(at);
		return base === undefined ? undefined : this.#rowsOf(at, base);
	}

	/** The bytes of `base` the value `cell` holds is over; `undefined` for a value with a text of its own. */
	#sliceAt(cell: RecordCell, { entry }: BaseSlice): ByteSpan | undefined {
		if (cell.form === 'child') {
			const held = this.#spanIn(this.#sideUnder(cell.at));
			if (held === undefined || held.kept || held.entry !== entry) return undefined;
			return this.parsed(cell.at) ? this.#writtenSpan(cell.at, held.span) : held.span;
		}
		return cell.form === 'leaf' && this.textRefFields(cell.text).entry === entry ? this.#textSpan(cell.text) : undefined;
	}

	/** Where the value `cell` of the read's record at `holder` stood, for one with a text of its own; `undefined` past its read. */
	#positionIn(holder: number, cell: RecordCell): ByteSpan | undefined {
		if (!this.parsed(holder) || (cell.form !== 'child' && cell.form !== 'leaf')) return undefined;
		return decodePosition(this, this.readOf(holder), cell.form === 'child' ? cell.at : cell.text);
	}

	/** The bytes from the first to the last of the entries the row `row` holds, as the read of the record at `holder` positions them; `undefined` for a row of none. */
	#entriesSpan(holder: number, row: number): ByteSpan | undefined {
		const cells = this.#rowCells(row);
		let span: ByteSpan | undefined;
		for (let n = 0; n < cells.length; n++) {
			const entry = decodeCell(this, cells[n]!);
			if (entry.form === 'unit') continue;
			const stood = entry.form === 'child' ? this.recordSpan(entry.at) : this.#positionIn(holder, entry)!;
			span = spanOver(span, stood);
		}
		return span;
	}

	/** Notes that `slot`, a side of the changed record at `holder` or of one of its sites, was written: the range the side stood over in the record it was copied from is replaced. A side whose range can't be told has the holder laid out anew. */
	#noteSide(holder: number, slot: TriviaSideName | number, cleared: boolean): void {
		const base = this.#baseIn(holder);
		if (base === undefined) return;
		const rows = this.#changing(base.table).rowsOf(holder);
		if (slot === 'leading' || slot === 'trailing') rows.replaceSide(0, 0, slot, base.span);
		else if (slot === 'inner' || !this.#noteSite(holder, slot, cleared, base, rows)) rows.layAnew(base.span);
	}

	/** Notes that the record at `at`, when it is a changed one, is given the rows `written` in place of those `replaces` names, sides of its units, whose cells keep no range: with other entries than it has it is laid out anew. */
	#noteUnits(at: number, written: readonly { readonly key: number; readonly cells: readonly number[] }[], replaces: (key: number) => boolean): void {
		const base = this.#baseIn(at);
		if (base === undefined) return;
		const held = new Map(this.#sitesOf(at).filter(([, row]) => row !== 0));
		const keeps = ([key, row]: readonly [number, number]): boolean => {
			const [cells, now] = [this.#rowCells(row), written.find((one) => one.key === key)?.cells];
			return now === undefined ? !replaces(key) : now.length === cells.length && now.every((cell, n) => this.#isSameEntry(cell, cells[n]!));
		};
		if (![...held].every(keeps) || written.some(({ key, cells }) => cells.length > 0 && !held.has(key))) this.#changing(base.table).rowsOf(at).layAnew(base.span);
	}

	/** Whether the cells `one` and `other` hold the same value: one entry, or two that spell the same, as a text and a comment do their copies. */
	#isSameEntry(one: number, other: number): boolean {
		if (one === other) return true;
		const [was, is] = [decodeCell(this, one), decodeCell(this, other)];
		if (was.form === 'text' || was.form === 'leaf') return (is.form === 'text' || is.form === 'leaf') && this.textRefFields(was.text).kind === this.textRefFields(is.text).kind && this.textOf(was.text) === this.textOf(is.text);
		if (was.form !== 'child' || is.form !== 'child' || was.kind !== is.kind) return false;
		const words = this.#widthOf(was.kind);
		const [old, now] = [this.words(was.at, words), this.words(is.at, words)];
		const [from, to] = [wordOf(was.at, this.format), wordOf(is.at, this.format)];
		return this.placesOf(was.kind).every((place) => {
			if (place[0] === 'side') return true;
			const [held, holds] = [old[from + place[0]]!, now[to + place[0]]!];
			if (!isCellPlace(place)) return held === holds;
			if (!place[1]) return this.#isSameEntry(held, holds);
			const [cells, others] = [this.#rowCells(held), this.#rowCells(holds)];
			if (cells.length !== others.length) return false;
			for (let n = 0; n < cells.length; n++) if (!this.#isSameEntry(cells[n]!, others[n]!)) return false;
			return true;
		});
	}

	#noteSite(holder: number, slot: number, cleared: boolean, base: BaseSlice, rows: BaseRows): boolean {
		const { word, item, side } = siteOfKey(slot, this.format);
		if (rows.whole || rows.holdsAll(word, item)) return true;
		const cell = this.#cellAt(holder, this.#cellPlace(this.kindAt(holder), word), item);
		const own = (cell === undefined ? undefined : this.#sliceAt(cell, base)) ?? rows.replacedNode(word, item);
		if (own === undefined) return false;
		rows.replaceSide(word, item, side, own);
		const { siteSideBits } = this.format.sideRows;
		if (cleared && !this.#sitesOf(holder).some(([at, row]) => row !== 0 && at !== slot && at >>> siteSideBits === slot >>> siteSideBits)) rows.replaceAll(word, item, own);
		return true;
	}

	/** Gives the changed record at `at` the fields `side` in place of those under its rows. */
	#setUnder(at: number, side: BuiltSide): void {
		const before = this.#sideWordOf(at);
		const under = this.#sideOf(side);
		this.#setSideWord(at, under);
		this.#writeOver(at, under, undefined, editableRows(decodeSideRows(this, before)));
		this.#dropSide(before, this.#sideWordOf(at), this.#borrowedBy(at));
	}

	#ownChildren(record: BuiltDraft, kind: number): void {
		const { data, base, holds } = record;
		const { held } = this.format;
		const at: number[] = [];
		const cells: number[] = [];
		for (const place of this.placesOf(kind)) {
			if (!isCellPlace(place) || isPatched(record, place[0])) continue;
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
		if (record.live === undefined) this.#copyRows(rows, copies, record.keeps);
		else if (record.placedSides === undefined && this.#keepLiveSide(record, layout, rows)) return;
		const movable = record.live === undefined || record.placedSides === undefined ? undefined : this.#movableRows(record.live, rows);
		for (const { key, cells, row } of record.placedSides ?? []) setRowAt(rows, key, row !== undefined && movable?.delete(row) === true ? row : this.#rowCopy(cells, copies));
		this.#placeSides(record, layout, rows);
		this.#fillCopies(copies);
	}

	#movableRows(live: number, rows: EditableRows): Set<number> {
		const held = decodeSideRows(this, this.#sideWordOf(live));
		const kept = new Set(rowCells(rows));
		return new Set(held === undefined ? [] : rowCells(held).filter((cell) => cell !== 0 && !kept.has(cell)));
	}

	#keepLiveSide({ data, base, live }: BuiltDraft, layout: number, rows: EditableRows): boolean {
		const side = this.#sideWordOf(live!);
		if (data[base + 1] !== sideUnderRows(this, side)) return false;
		const sites = decodeSideRows(this, side)?.sites ?? [];
		if (rows.sites.length !== sites.length || rows.sites.some(([key, cell], n) => key !== sites[n]![0] || cell !== sites[n]![1])) return false;
		data[base] = (data[base]! | layout) >>> 0;
		data[base + 1] = side;
		return true;
	}

	#carriedSides(record: BuiltDraft, from: number, kind: number): RecordSides {
		const sides = this.#sidesAt(from);
		if (sides.rows.sites.length > 0) sides.rows.sites = this.#carriedSites(record, from, kind, sides.rows.sites);
		return sides;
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

	#carriedSites(record: BuiltDraft, from: number, kind: number, sites: EditableRows['sites']): EditableRows['sites'] {
		const kept: (readonly [key: number, cell: number])[] = [];
		const moved = new Map<number, (readonly [key: number, cell: number])[]>();
		const places = this.placesOf(kind);
		for (const site of sites) {
			const { word, item } = siteOfKey(site[0], this.format);
			const flag = places.find((place): place is FlagPlace => isFlagPlace(place) && place[0] === word && place[1] === item);
			if (flag === undefined && isPatched(record, word)) {
				const rows = moved.get(word);
				if (rows === undefined) moved.set(word, [site]);
				else rows.push(site);
			} else if (flag === undefined || this.#holdsUnit(record.at, flag, item)) kept.push(site);
		}
		if (moved.size === 0) return kept;
		for (const [word, rows] of moved) kept.push(...this.#realignedSites(from, this.#cellPlace(kind, word), rows, record.patched!.findLast(([patched]) => patched === word)![1]));
		return kept.sort(([a], [b]) => a - b);
	}

	#realignedSites(from: number, place: CellPlace, sites: EditableRows['sites'], given: unknown): EditableRows['sites'] {
		const held = this.#itemsAt(from, place);
		if (!sites.some(([key]) => isUnitItem(held[siteOfKey(key, this.format).item]))) return [];
		const { own, source } = namesIn(this);
		const places = unitPlaces(place[1] ? (given as readonly unknown[]) : [given], held, { own: { ...own, held: String }, source: { ...source, held: String } });
		return sites.flatMap(([key, cell]) => {
			const { word, item, side } = siteOfKey(key, this.format);
			const at = places.get(item);
			return at === undefined ? [] : [[siteKey(word, at, side, this.format)!, cell] as const];
		});
	}

	#itemsAt(at: number, [word, run]: CellPlace): readonly (string | number)[] {
		const cell = this.words(at, word + 1)[wordOf(at, this.format) + word]!;
		return Array.from(run ? this.#rowCells(cell) : [cell], (held, item) => {
			const found = decodeCell(this, held);
			if (found.form === 'unit') return found.kind;
			return found.form === 'child' ? cellNameOf(found.at) : cellNameOf(at, [word, item]);
		});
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
		const { base } = side;
		if (base !== undefined) this.#changing(base.table).rowsOf(record.at).layAnew(base.span);
		record.data[at] = this.#sideOf({ ...side, delimiter, separator });
		if (before !== 0 && (record.live === undefined || before !== sideUnderRows(this, this.#sideWordOf(record.live)))) this.drop(before, this.format.held.side);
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

	allocationAt(at: number): number | undefined {
		return this.#allocations[chunkOf(at, this.format)];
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
			const holds = cell?.form === 'leaf' && cell.kind === kind && (built === undefined ? isSameSpan(this.leafSpan(link.at, cell.text), named!.$span) : cell.text === built.$textRef.at);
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
		return this.node(start.at, start, OWN_LINK);
	}

	replaceRoot({ start }: OwnerRoute, made: RecordHandle): void {
		if (!isRecordPosition(made)) return noteChange(start);
		const { at } = start;
		const next = this.#ownStart(made, made.$link as RouteRoot);
		const pair = this.#pairOf.get(made.$at);
		if (pair !== undefined && this.#pairs[pair]!.live === at) return this.#prepare(start, (this.#pairs[pair]!.start = next));
		this.#replaceStart(start, next);
		noteChange(next);
		if (start.layout !== undefined) start.layout.at = undefined;
		this.#takeOverScope(at, made.$at);
		this.release(at);
		this.#releaseCount++;
		this.#leafHolder = undefined;
	}

	#prepare(start: RouteRoot, next: RouteRoot): void {
		start.owner ??= { start, follow: this.#follows, refusal: undefined };
		this.#settleSurvivors(next);
		const left = this.#left;
		for (let n = 0; n < left.length; n += 4) {
			const [words, at] = this.#cellOf(left[n]!, left[n + 1]!, left[n + 2]!);
			this.#leftWords.push(words);
			this.#leftAt.push(at, at + left[n + 3]!);
		}
		for (const { at } of this.#pairs) {
			const base = this.#baseIn(at);
			if (base !== undefined) this.#changing(base.table);
		}
		for (const { data, base, words: width, live } of this.#pairs) this.#unshare(this.#chunk(live!, width), wordOf(live!, this.format) + 1, data[base + 1]!, this.#noteWrite);
		this.#reserve(this.#pairs.length);
		this.#prepared = { start, next };
	}

	updating<T>({ start }: OwnerRoute, build: () => T): T {
		this.#crossReleases();
		const unread = this.#unread;
		if (unread.scope !== start.scope) this.#unread = unreadIn(start.scope);
		this.#updated = start;
		try {
			const made = this.scope(build);
			if (this.#prepared !== undefined) this.#commit(this.#prepared);
			this.#crossReleases();
			return made;
		} finally {
			this.#unread = unread;
			this.#updated = undefined;
			this.#forgetPairs(0, 0, 0);
		}
	}

	#commit({ start, next }: Prepared): void {
		const left = this.#leftWords;
		for (let n = 0; n < left.length; n++) left[n]!.fill(0, this.#leftAt[n * 2]!, this.#leftAt[n * 2 + 1]!);
		for (const [words, at, value] of this.#unshared) words[at] = value;
		for (const record of this.#pairs) this.#commitPair(record);
		this.#replaceStart(start, next);
		noteChange(next);
		if (start.layout !== undefined) start.layout.at = undefined;
		for (const { at } of this.#pairs) this.release(at);
		this.#releaseCount++;
		this.#leafHolder = undefined;
	}

	#commitPair({ data, base, at, words: width, live, start }: BuiltDraft): void {
		const slice = this.#baseIn(at);
		if (slice !== undefined) this.#tableAt(slice.table)!.table.settle(at, live!, live!);
		const into = this.#chunk(live!, width);
		const to = wordOf(live!, this.format);
		const places = this.placesOf(headerKind(data[base]!, this.format));
		for (const place of places) {
			if (!isCellPlace(place)) continue;
			const word = place[0];
			const cell = data[base + word]!;
			if (cell === into[to + word]) into[to + word] = 0;
			else if (place[1]) this.#commitRun(cell, into[to + word]!);
		}
		for (let n = 0; n < width; n++) {
			const held = into[to + n]!;
			into[to + n] = data[base + n]!;
			data[base + n] = held;
		}
		for (const place of places) {
			if (!isCellPlace(place) || !place[1] || !this.#sameLength(data[base + place[0]]!, into[to + place[0]]!)) continue;
			const run = into[to + place[0]]!;
			into[to + place[0]] = data[base + place[0]]!;
			data[base + place[0]] = run;
		}
		if (start === undefined) return;
		start.at = live!;
		start.allocation = this.#allocations[chunkOf(live!, this.format)]!;
	}

	#commitRun(cell: number, was: number): void {
		if (cell === 0 || was === 0) return;
		const length = this.#runLength(cell);
		const wasLength = this.#runLength(was);
		const items = this.#chunk(cell >>> 2, length + 1);
		const held = this.#chunk(was >>> 2, wasLength + 1);
		const at = wordOf(cell >>> 2, this.format) + 1;
		const from = wordOf(was >>> 2, this.format) + 1;
		if (length !== wasLength) {
			for (let n = 0; n < length && n < wasLength; n++) if (items[at + n] === held[from + n]) held[from + n] = 0;
			return;
		}
		for (let n = 0; n < length; n++) {
			const item = items[at + n]!;
			const displaced = held[from + n]!;
			held[from + n] = item;
			items[at + n] = item === displaced ? 0 : displaced;
		}
	}

	#runLength(cell: number): number {
		if (cell === 0) return 0;
		const run = cell >>> 2;
		return this.#chunk(run, 1)[wordOf(run, this.format)]!;
	}

	#sameLength(one: number, other: number): boolean {
		return one !== 0 && other !== 0 && this.#runLength(one) === this.#runLength(other);
	}

	#settleSurvivors(top: Link): void {
		if (this.#survivors.length === 0) return;
		const under = new Set<number>();
		const leaving = (link: Link | null): void => {
			for (let step = link; step !== null && !under.has(step.at); step = step.link) under.add(step.at);
		};
		this.#leftLinks.forEach((link, n) => {
			leaving(link);
			under.add(this.#left[n * 4]!);
		});
		const claims = Map.groupBy(this.#survivors, ({ node }) => node.$at);
		for (const [at, placed] of claims) {
			const { $link: link, $cellWord: word = NO_STEP, $item: item = -1 } = placed[0]!.node;
			const holder = link!.at;
			const away = this.#leaves(holder, word, item) || under.has(at);
			const stands = placed.find(({ place }) => place.at === at);
			if (stands !== undefined) {
				if (away) this.#copyInto(stands.place, at);
				continue;
			}
			if (away || !this.#stagedWithout(holder, word, item, at)) continue;
			const first = placed.reduce((one, other) => (precedes(other.place, one.place, top, this.format) ? other : one));
			const [cells, cellAt] = this.#cellOf(first.place.link!.at, first.place.word, first.place.item);
			const copy = cells[cellAt]!;
			cells[cellAt] = builtCell(at, copy & 3);
			this.drop(copy >>> 2, this.format.held.record);
			this.#leave(holder, link!, word, item);
			leaving(link!);
		}
	}

	#leaves(holder: number, word: number, item: number): boolean {
		const left = this.#left;
		for (let n = 0; n < left.length; n += 4) if (left[n] === holder && left[n + 1] === word && item >= left[n + 2]! && item < left[n + 2]! + left[n + 3]!) return true;
		return false;
	}

	#stagedWithout(holder: number, word: number, item: number, at: number): boolean {
		const staged = this.#pairs.find(({ live }) => live === holder);
		if (staged === undefined) return false;
		if (this.#cellPlace(this.kindAt(staged.at), word)[1]) {
			const list = this.words(staged.at, word + 1)[wordOf(staged.at, this.format) + word]!;
			if (list === 0 || decodeListCell(this, list).len <= item) return true;
		}
		const [cells, cellAt] = this.#cellOf(staged.at, word, item);
		return cells[cellAt]! >>> 2 !== at;
	}

	#copyInto(place: RouteRoot, at: number): void {
		const [cells, cellAt] = this.#cellOf(place.link!.at, place.word, place.item);
		cells[cellAt] = builtCell(this.placeCopy(at), cells[cellAt]! & 3);
	}

	#unborrow(minted: number, pairs: number, left: number, survivors: number): void {
		const moved = new Set<number>();
		for (let n = 0; n < this.#left.length; n += 4) {
			const [words, at] = this.#cellOf(this.#left[n]!, this.#left[n + 1]!, this.#left[n + 2]!);
			for (let item = at; item < at + this.#left[n + 3]!; item++) moved.add(words[item]! >>> 2);
		}
		for (let n = this.#mintedCount - 1; n >= minted; n--) {
			const at = this.#minted[n]!;
			if (!this.#current(at, this.#mintedWords[n]!)) continue;
			const pair = this.#pairOf.get(at);
			this.#unborrowCells(at, pair === undefined ? undefined : this.#pairs[pair]!.live, moved);
		}
		this.#forgetPairs(pairs, left, survivors);
	}

	#unborrowCells(at: number, live: number | undefined, moved: ReadonlySet<number>): void {
		const kind = this.kindAt(at);
		const width = this.#widthOf(kind);
		const words = this.#chunk(at, width);
		const start = wordOf(at, this.format);
		const was = live === undefined ? undefined : this.#chunk(live, width);
		const from = live === undefined ? 0 : wordOf(live, this.format);
		for (const place of this.placesOf(kind)) {
			if (!isCellPlace(place)) continue;
			const word = place[0];
			const cell = words[start + word]!;
			const held = was === undefined ? 0 : was[from + word]!;
			if (cell === 0) continue;
			if (cell === held || moved.has(cell >>> 2)) words[start + word] = 0;
			else if (place[1]) this.#unborrowItems(cell, held, moved);
		}
		if (was !== undefined) this.#unshare(words, start + 1, was[from + 1]!, this.#writeNow);
	}

	#unborrowItems(cell: number, held: number, moved: ReadonlySet<number>): void {
		const length = this.#runLength(cell);
		const heldLength = this.#runLength(held);
		const items = this.#chunk(cell >>> 2, length + 1);
		const at = wordOf(cell >>> 2, this.format) + 1;
		const was = held === 0 ? undefined : this.#chunk(held >>> 2, heldLength + 1);
		const from = held === 0 ? 0 : wordOf(held >>> 2, this.format) + 1;
		for (let n = 0; n < length; n++) {
			const item = items[at + n]!;
			if (item !== 0 && (moved.has(item >>> 2) || (was !== undefined && n < heldLength && item === was[from + n]))) items[at + n] = 0;
		}
	}

	#forgetPairs(pairs: number, left: number, survivors: number): void {
		for (let n = pairs; n < this.#pairs.length; n++) this.#pairOf.delete(this.#pairs[n]!.at);
		this.#pairs.length = pairs;
		this.#pairSites.length = pairs * 3;
		this.#pairLinks.length = pairs;
		this.#left.length = left;
		this.#leftLinks.length = left / 4;
		this.#survivors.length = survivors;
		this.#leftWords.length = 0;
		this.#unshared.length = 0;
		this.#leftAt.length = 0;
		this.#prepared = undefined;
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

	/** The text `span` covers in the source the read's record at `node` was read from. */
	readText(node: number, span: ByteSpan): string {
		this.liveWords(node);
		return this.spanText(this.sourceText(this.sourceOf(node), node), node, span);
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
		return this.textOfFields(this.textRefFields(textRef), textRef);
	}

	/** The text the TextRef holding `fields` names (`textOf`), `node` the address of what is asked for, which a refusal names. */
	textOfFields({ entry, offset, length }: TextRefFields, node: number): string {
		const source = this.sourceText(entry, node);
		if (length !== undefined) return this.spanText(source, node, { start: offset, end: offset + length });
		return source.text ?? this.#wholeText(source, node);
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

	/** The address of the source entry the read's record at `at` was read from, which its read's own side record names. */
	sourceOf(at: number): number {
		const read = this.readOf(at);
		const source = decodeSideSource(this.words(read, 1), wordOf(read, this.format), this.format);
		if (source === undefined) throw new Error(`the read at ${read} names no source`);
		return source;
	}

	/** The bytes the read's record at `at` took in its source: its side record's span, or, for a comment's and one inside a comment, whose cells hold texts of their own, its position. A directive's side record holds the text it keeps in place of its span (`SideSpan.kept`), so it has a position too. */
	recordSpan(at: number): ByteSpan {
		const side = this.#sideUnder(at);
		const held = this.#spanIn(side);
		return held === undefined || held.kept ? this.#positionOf(this.#readUnder(at, side), at) : held.span;
	}

	/** The text the record at `at` keeps beside its cells, a directive's or an opaque token's, held once more for a copy of that record; `undefined` for a record that keeps none. */
	#keptText(at: number): Pick<BuiltSide, 'text' | 'opaqueToken'> | undefined {
		const held = this.#spanIn(this.#sideUnder(at));
		if (held?.kept !== true) return undefined;
		this.holdText(held.entry);
		return { text: held, opaqueToken: held.opaqueToken };
	}

	/** The spelling of the opaque token at `at`, a token its kind's slots don't make up; `undefined` for any other record. */
	opaqueText(at: number): string | undefined {
		const held = this.#spanIn(this.#sideUnder(at));
		if (held?.opaqueToken !== true) return undefined;
		return this.textOfFields({ kind: BLANK_KIND_ID, entry: held.entry, offset: held.span.start, length: held.span.end - held.span.start }, at);
	}

	#spanIn(side: number): HeldSpan | undefined {
		return side === 0 ? undefined : decodeSideSpan(this.words(side, 1), wordOf(side, this.format), this.format);
	}

	#positionOf(read: number, at: number): ByteSpan {
		const span = decodePosition(this, read, at);
		if (span === undefined) throw new Error(`the read at ${read} keeps no position of the value at ${at}`);
		return span;
	}

	#sideUnder(at: number): number {
		return sideUnderRows(this, this.#sideWordOf(at));
	}

	/** The address of the own side record of the read that left the record at `at`, which every record that read left names. */
	readOf(at: number): number {
		return this.#readUnder(at, this.#sideUnder(at));
	}

	#readUnder(at: number, side: number): number {
		const read = side === 0 ? undefined : decodeSideRead(this.words(side, 1), wordOf(side, this.format), this.format);
		if (read === undefined) throw new Error(`the record at ${at} names no read, so no read wrote it`);
		return read;
	}

	/** The node a read left that `name` names past a call: the handle of its record, or, for a node a cell of the record names, its read data, its kind, span and text taken by its TextRef when `name` carries one. */
	named(name: { readonly $node: number; readonly $site?: CellSite; readonly $span: { readonly start: number; readonly end: number }; readonly $type: number } | NamedLeaf, link: Link | null = null, word = NO_STEP, item = -1): unknown {
		if ('$textRef' in name) {
			const text = this.textRefFields(name.$textRef);
			return parsedLeaf(this, name.$node, text.kind, this.leafSpan(name.$node, name.$textRef, text), name.$site, this.liveWords(name.$node), undefined, text, link);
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
		return this.#documentView(root, start);
	}

	#documentView(root: number, start: RouteRoot): object {
		this.#roots.set(root, start);
		const regions = this.#errors.get(this.sourceOf(root)) ?? NO_ERRORS;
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
	readonly paired?: RecordHandle;
}

interface KeptRecord {
	readonly at: number;
	readonly node: RecordHandle | undefined;
}

type KeptForm = { readonly form: 'layout'; readonly kind: number } | ({ readonly form: 'record' } & KeptRecord) | { readonly form: 'text'; readonly kind: number; readonly text: string };

const NO_INSIDE = 'a record writer does not write an inner side on a node with no record, which has no inside';
const READ_SIDE = "a record writer does not write a side of a read's node, which its read's list of replaced ranges holds";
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
	throw new Error(`cannot write a ${engine.language.name} node into a side of a ${holder.language.name} node`);
}

function readCoordinateOf(entry: object): NodeCoordinate | undefined {
	return treeTokenOf(entry) === undefined ? undefined : coordinateOf(entry);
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
	if (typeof value === 'string') return builtCell(arena.textRef(BLANK_KIND_ID, value));
	const ref = arenaRefOf(value);
	if (typeof value === 'object' && ref?.arena !== arena) refuseOtherEngine(BUILT_RECORD, value, arena.owner);
	if (isLeafLiteral(value)) {
		arena.refuseOtherLanguage(value);
		if (!isPlaced(value)) arena.noteLeaf(value, record, word, item);
		return builtCell(arena.textRef(value.$type, value[LEAF_TEXT]));
	}
	if (ref === undefined && typeof value === 'object') return isRecordPosition(value) ? builtCell(arena.placeKept(value, record, word, item)) : parsedCell(arena, value, record, word, item);
	if (ref === undefined) throw new Error(`a built record holds only nodes its own engine built, not ${foreignValue(value)}`);
	if (ref.at !== undefined) return builtCell(arena.place(value as RecordHandle, record, word, item));
	const leaf = value as LeafHandle;
	refuseReleasedLeaf(leaf, arena);
	if (leaf.$site !== undefined) arena.placeLeafSides(record, word, item, leaf.$site);
	return builtCell(arena.placeTextRef(leaf.$type, ref.text));
}

/** Writes the count `value` to the word at `at` of a fresh record. */
export function storeCount(data: WritableWords, at: number, value: unknown): void {
	data[at] = (value as number) >>> 0;
}

/** Sets the presence bits `mask` of the word at `at` of a fresh record. */
export function storeFlag(data: WritableWords, at: number, mask: number): void {
	data[at] = (data[at]! | mask) >>> 0;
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
	if (treeOf(value)?.arena !== arena) throw new Error(otherEngineRefusal(BUILT_RECORD, value));
	const kind = (value as { readonly $type?: unknown }).$type;
	refuseReleasedCoordinate(value, named, arena);
	if (placesReadRecord(arena, named, kind)) return builtCell(arena.placeCopy(named.$node));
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
	if (arena !== undefined && arena.owner !== owner) throw new Error(otherEngineRefusal(holder, value));
}

function otherEngineRefusal(holder: string, value: object): string {
	const kind = (value as { readonly $type?: unknown }).$type ?? coordinateOf(value)?.$type;
	return `${holder} holds only nodes its own engine built or parsed, and the node of kind ${String(kind)} belongs to another engine: build or parse it with this one`;
}

function foreignValue(value: unknown): string {
	if (typeof value !== 'object' || value === null) return `a ${typeof value}`;
	const kind = (value as { readonly $type?: unknown }).$type;
	if (typeof kind !== 'number') return `an object with keys ${Object.keys(value).slice(0, 6).join(', ')}`;
	if (coordinateOf(value) !== undefined) return `a node of kind ${kind} read from a tree`;
	return `an object node of kind ${kind}`;
}

function unchangedRun(change: ListChange, items: ChunkWords, values: readonly number[]): boolean {
	if (change.length !== items.length) return false;
	let [at, next] = [0, 0];
	for (const piece of change.pieces) {
		if (!isKeptRun(piece)) {
			for (let n = 0; n < piece.length; n++) if (values[next++] !== items[at++]) return false;
		} else if (piece.start !== at) return false;
		else at += piece.length;
	}
	return true;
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
	(record.patched ??= []).push([word, value]);
	if (record.live === undefined) arena.dropCell(replaced, false);
}

export function patchList(arena: Arena, record: BuiltDraft, word: number, change: readonly unknown[] | ListChange): void {
	if (change instanceof ListChange && arena.placeRuns(record, word, change)) return;
	const items = change instanceof ListChange ? change.items() : change;
	const kept = record.keeps ? undefined : record.kept?.[word];
	if (Array.isArray(kept) && kept.length === items.length && items.every((item, n) => item === kept[n])) return;
	if (record.live === undefined) arena.dropCell(record.data[record.base + word]!, true);
	record.data[record.base + word] = 0;
	(record.patched ??= []).push([word, items]);
	storeList(arena, record, word, items);
}

export function patchCount(record: BuiltDraft, word: number, value: unknown): void {
	storeCount(record.data, record.base + word, value);
}

export function patchFlag(record: BuiltDraft, word: number, mask: number, on: unknown): void {
	const at = record.base + word;
	record.data[at] = on ? (record.data[at]! | mask) >>> 0 : (record.data[at]! & ~mask) >>> 0;
}
