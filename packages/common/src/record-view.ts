import type { ByteSpan, NodeCoordinate, QuerySlotEntry } from '@sittir/types';
import { type ChunkWords, type ReadIdentity, type RecordWords, type TreeHandle } from './read.ts';
import { blankArmStored } from './blank-arm.ts';
import { spelledMember } from './spelled.ts';
import { arenaRefOf } from './built-ref.ts';
import { undoIfFillFails } from './list-fills.ts';
import { treeOf } from './tree-token.ts';
import { treeNativeSlots, treeSlotTable, type TreeEngineHandle } from './engine-scope.ts';
import { type Arena } from './built-arena.ts';
import { builderInputs, type BuilderInputs } from './builder-inputs.ts';
import {
	decodeCell,
	decodeListCell,
	decodeSideDelimiter,
	decodeSideSpan,
	decodeSideSeparatorKind,
	headerKind,
	sideListSettingOffset,
	sideUnderRows,
	wordOf,
	type CellSite,
	type RecordCell
} from './record-cell.ts';
import { asReadOutput, coordinateOf, holdParsedTree, isStorageKey, type ReadOutput } from './node-data.ts';
import { opaqueText, refusePartOfOpaque, slotTablesOf, storedSlotRead } from './stored-slot.ts';
import { dataOf, HANDLE, isObjectNode, isRecordPosition, LINK, refuseExpired, refuseExpiredLink, RELEASE_COUNT, resolveRoot, type Link, type RecordHandle, type RecordPosition, type Routed, type RoutedCoordinate } from './handle.ts';

export function positionWords(position: RecordPosition): ChunkWords {
	const own = (position as Partial<RecordHandle>).$words;
	if (own !== undefined) return own;
	return recordsOf(position.$tree).words(position.$at, 2);
}

/** The address a record position or handle holds, `undefined` for any other value. */
export function recordOf(value: unknown): number | undefined {
	if (!isRecordPosition(value)) return undefined;
	resolveRoot(value);
	return value.$at;
}

function recordsOf(tree: TreeHandle): Arena {
	if (tree.arena === undefined) throw new Error('a record view needs the handle a built arena reads through');
	return tree.arena;
}

/** The words of the record at `at`, `length` of them, and where the record starts in them. */
function wordsAt(
	records: RecordWords,
	at: number,
	length: number
): { readonly words: ChunkWords; readonly start: number } {
	return { words: records.words(at, length), start: wordOf(at, records.format) };
}

export function freedRecord(at: number): string {
	return `the node at ${at} was released: the chunk its record was in is freed`;
}

export function liveWords(holder: RecordPosition, length = 1): ChunkWords {
	const records = recordsOf(holder.$tree);
	const handle = holder as Partial<RecordHandle>;
	const passed = handle.$cache;
	if (passed !== undefined && passed[RELEASE_COUNT] === records.releaseCount) return handle.$words!;
	refuseExpired(holder);
	const words = handle.$words ?? records.words(holder.$at, length);
	records.refuseReleasedRead(holder.$at, words);
	const cache = handle.$cache;
	if (cache !== undefined) cache[RELEASE_COUNT] = records.releaseCount;
	return words;
}

export function cacheOf(node: RecordHandle): Record<number, unknown> {
	liveWords(node);
	return (node.$cache ??= { $link: null, [RELEASE_COUNT]: recordsOf(node.$tree).releaseCount });
}

function holderWords(holder: RecordPosition, length: number): { readonly words: ChunkWords; readonly start: number; readonly records: RecordWords } {
	const records = recordsOf(holder.$tree);
	return { words: liveWords(holder, length), start: wordOf(holder.$at, records.format), records };
}

function sideWordsAt(records: RecordWords, side: number): { readonly words: ChunkWords; readonly start: number } {
	const { words: head, start } = wordsAt(records, side, 1);
	const mask = head[start]!;
	const { format } = records;
	const held = [format.sideDelimiter, format.sideSeparatorKind].filter((bit) => (mask & bit) !== 0);
	const length = held.reduce((most, bit) => Math.max(most, sideListSettingOffset(head, start, mask, format, bit) + 1), sideListSettingOffset(head, start, mask, format, format.sideDelimiter));
	return wordsAt(records, side, length);
}

/** The header kind of the record a read left at `at` of the built arena `tree`, with the span its side record holds. */
function parsedSpan(tree: TreeHandle, at: number): { readonly kind: number; readonly span: ByteSpan } {
	const records = recordsOf(tree);
	const { words, start } = wordsAt(records, at, 2);
	const kind = headerKind(words[start]!, records.format);
	const side = sideUnderRows(records, words[start + 1]!);
	if (side === 0) throw new Error(`a read's record of kind ${kind} names no side record, so no span`);
	const sides = sideWordsAt(records, side);
	const span = decodeSideSpan(sides.words, sides.start, records.format);
	if (span === undefined) throw new Error(`the side record of a read's record of kind ${kind} holds no span`);
	return { kind, span: span.span };
}

/** The record a read left at `at` of the built arena `tree` is, as a position: its kind, and its coordinate, which names it by its address. */
export function parsedPosition(tree: TreeHandle, at: number, link: Link | null = null, word = -1, item = -1): RecordPosition {
	const { kind, span } = parsedSpan(tree, at);
	return positionAt(tree, at, kind, { $node: at, $span: span, $type: kind } as unknown as NodeCoordinate, link, word, item);
}

function positionAt(tree: TreeHandle, at: number, kind: number, coordinate: NodeCoordinate, link: Link | null, word: number, item: number): RecordPosition {
	return { $type: kind, $tree: tree, $at: at, $_layout: { at: coordinate }, $link: link, $cellWord: word, $item: item };
}

export function recordDelimiter(holder: RecordPosition): number | undefined {
	return recordListSetting(holder, decodeSideDelimiter);
}

export function recordSeparator(holder: RecordPosition): number | undefined {
	return recordListSetting(holder, decodeSideSeparatorKind);
}

function recordListSetting(holder: RecordPosition, decode: (words: ChunkWords, at: number, format: RecordWords['format']) => number | undefined): number | undefined {
	const held = holderWords(holder, 2);
	const side = sideUnderRows(held.records, held.words[held.start + 1]!);
	if (side === 0) return undefined;
	const { words, start } = sideWordsAt(held.records, side);
	return decode(words, start, held.records.format);
}

const rows = new WeakMap<object, Record<string, unknown>>();

export function rowOf(node: RecordPosition, wrap: (data: object, tree: TreeHandle) => unknown): Record<string, unknown> {
	const known = rows.get(node);
	if (known !== undefined) return known;
	const row = wrap(rowData(node) as object, node.$tree) as Record<string, unknown>;
	undoIfFillFails(rows, node, undefined);
	rows.set(node, row);
	return row;
}

/** The read data of a read's record in the built arena whose kind has no view: its kind and source text. */
export function rowData(stub: RecordPosition): unknown {
	const at = coordinateOf(stub);
	if (at === undefined) throw new Error('a record view names no row');
	if (stub.$tree.arena === undefined) throw new Error('a record view needs the handle a built arena reads through');
	return parsedLeaf(stub.$tree.arena, stub.$at, stub.$type, at.$span, undefined, positionWords(stub), undefined, undefined, stub.$tree.arena.linkOf(stub));
}

type Members = Readonly<Record<string, (...args: unknown[]) => unknown>>;

/** A handle's trivia `side` read or written with `items`, through its row's `$trivia`. */
export function rowTrivia(node: RecordPosition, wrap: (data: object, tree: TreeHandle) => unknown, side: string, items: readonly unknown[]): unknown {
	return (rowOf(node, wrap).$trivia as Members)[side]!(...items);
}

/** The node the cell at `site` of the read's record at `holder` names, a node with no record of its own, or, with no site, the content sharing the record's own row, as read data: its kind, its text, which it takes from the arena when asked, from `source` when its caller read the entry from its TextRef, and its coordinate, which names it by its holder and site. */
export function parsedLeaf(arena: Arena, holder: number, kind: number, span: ByteSpan, site: CellSite | undefined, words: ChunkWords, checked: number | undefined, source: number | undefined, link: Link | null): ReadOutput {
	const at = site === undefined ? { $node: holder, $span: span, $type: parsedSpan(arena.tree, holder).kind, [RELEASE_COUNT]: checked ?? -1, [LINK]: link } : { $node: holder, $site: site, $span: span, $type: kind, [RELEASE_COUNT]: checked ?? -1, [LINK]: link };
	let kept: string | undefined;
	const text = (): string => {
		const count = arena.releaseCount;
		if (at[RELEASE_COUNT] !== count) {
			refuseExpiredLink(link);
			arena.refuseReleasedRead(holder, words);
			at[RELEASE_COUNT] = count;
		}
		return (kept ??= arena.spanText(arena.sourceText(source ?? arena.sourceOf(holder, words), holder), holder, span));
	};
	const leaf = asReadOutput({ $type: kind, $text: text, $_layout: { at: at as unknown as NodeCoordinate }, $words: words });
	holdParsedTree(leaf, arena.token);
	return leaf;
}

export function holderLink(holder: RecordPosition, arena: Arena): Link | null {
	const cache = (holder as Partial<RecordHandle>).$cache;
	if (cache === undefined) return arena.linkOf(holder);
	return cache.$link ?? (cache.$link = arena.linkOf(holder));
}

export function linkUnder(node: object, arena: Arena): Link | null {
	return isRecordPosition(node) ? holderLink(node, arena) : ((node as Routed).$link ?? (coordinateOf(node) as RoutedCoordinate | undefined)?.[LINK] ?? null);
}

export function carryRoute<T extends object>(from: object, to: T): T {
	const route = from as Routed;
	if (route.$cellWord === undefined) return to;
	return Object.assign(to, { $link: route.$link, $cellWord: route.$cellWord, $item: route.$item });
}

export function routeReadOf(node: object): ReadIdentity | undefined {
	return treeOfNode(node)?.arena?.readOfView(node);
}

function cellData(holder: RecordPosition, cell: RecordCell, word: number, item: number, route: Link | null | undefined): unknown {
	const arena = holder.$tree.arena;
	if (arena === undefined) throw new Error('a record view needs the handle a built arena reads through');
	switch (cell.form) {
		case 'absent':
			return undefined;
		case 'leaf': {
			const link = route === undefined ? holderLink(holder, arena) : route;
			if (!arena.parsed(holder.$at)) return arena.leafAt(cell.kind, cell.text, holder.$at, word, item, positionWords(holder), link);
			const { entry, span } = arena.textRefSlice(cell.text);
			return parsedLeaf(arena, holder.$at, cell.kind, span, arena.namesOwnNode(holder.$at, word, item) ? undefined : [word, item], positionWords(holder), arena.releaseCount, entry, link);
		}
		case 'text':
			return arena.textOf(cell.text);
		case 'child':
			return arena.node(cell.at, route === undefined ? holderLink(holder, arena) : route, word, item);
		case 'unit':
			return cell.kind;
	}
}

/** The value of the one-cell slot whose cell is at `word` of the record `holder` is at, as read data, its route the link `route`, by default the one `holder` makes. */
export function recordSlot(holder: RecordPosition, word: number, route?: Link | null): unknown {
	return cellData(holder, slotCell(holder, word), word, 0, route);
}

export function recordPresent(holder: RecordPosition, word: number): boolean {
	return slotCell(holder, word).form !== 'absent';
}

function slotCell(holder: RecordPosition, word: number): RecordCell {
	const { words, start, records } = holderWords(holder, word + 1);
	return decodeCell(records, words[start + word]!);
}

/** The list the cell at `word` of a holder names. */
function listOf(holder: RecordPosition, word: number): { readonly records: RecordWords; readonly run: number; readonly len: number } {
	const { words, start, records } = holderWords(holder, word + 1);
	const runs = builtArena(holder) ?? records;
	return { records: runs, ...decodeListCell(runs, words[start + word]!) };
}

function builtArena(holder: RecordPosition): Arena | undefined {
	const arena = holder.$tree.arena;
	return arena === undefined || arena.parsed(holder.$at) ? undefined : arena;
}

function itemData(holder: RecordPosition, cell: RecordCell, word: number, item: number, route: Link | null | undefined): unknown {
	return cell.form === 'absent' ? null : cellData(holder, cell, word, item, route);
}

/** The items of the slot whose cell is at `word` of the record `holder` is at, a list's when `run` says its cell names a run of item cells, each as read data. */
export function recordSlots(holder: RecordPosition, word: number, run: boolean, hydrate?: (value: unknown) => unknown, route?: Link | null): readonly unknown[] {
	if (!run) {
		const value = recordSlot(holder, word, route);
		return value === undefined ? [] : [hydrate === undefined ? value : hydrate(value)];
	}
	const { records, run: at, len } = listOf(holder, word);
	const items: unknown[] = [];
	if (len === 0) return items;
	const { words, start } = wordsAt(records, at, len);
	for (let n = 0; n < len; n++) {
		const value = itemData(holder, decodeCell(records, words[start + n]!), word, n, route);
		items.push(hydrate === undefined ? value : hydrate(value));
	}
	return items;
}

/** Item `item` of the list whose cell is at `word` of the record `holder` is at, as read data. */
export function recordItem(holder: RecordPosition, word: number, item: number): unknown {
	return itemData(holder, itemCell(holder, word, item), word, item, undefined);
}

function itemCell(holder: RecordPosition, word: number, item: number): RecordCell {
	const { records, run } = listOf(holder, word);
	const { words, start } = wordsAt(records, run, item + 1);
	return decodeCell(records, words[start + item]!);
}

/** The record the cell at `word` of the record `holder` is at names, or item `item` of the list it names, as a position; nothing when the cell names no record. */
export function childPosition(holder: RecordPosition, word: number, item?: number): RecordPosition | undefined {
	const cell = item === undefined ? slotCell(holder, word) : itemCell(holder, word, item);
	const arena = holder.$tree.arena;
	if (cell.form !== 'child' || arena === undefined) return undefined;
	return { $type: arena.kindAt(cell.at), $tree: holder.$tree, $at: cell.at, $_layout: undefined, $link: holderLink(holder, arena), $cellWord: word, $item: item ?? 0 };
}

/** The number of items the slot whose cell is at `word` of the record `holder` is at holds, a list's when `run` says its cell names a run of item cells. */
export function recordLength(holder: RecordPosition, word: number, run: boolean): number {
	if (!run) return recordPresent(holder, word) ? 1 : 0;
	return listOf(holder, word).len;
}

/** How many times the counted keyword whose word is at the generated `word` offset of the record `holder` is at occurs. */
export function recordCount(holder: RecordPosition, word: number): number {
	const { words, start } = holderWords(holder, word + 1);
	return words[start + word]!;
}

/** Whether the presence bit at the generated `word` offset of the record `holder` is at is set. */
export function recordFlag(holder: RecordPosition, word: number, bit: number): boolean {
	const { words, start } = holderWords(holder, word + 1);
	return ((words[start + word]! >>> bit) & 1) === 1;
}

export function chosenSeparatorOf(node: object): unknown {
	return chosenListSetting(node, '_separator', recordSeparator);
}

function chosenDelimiterOf(node: object): unknown {
	return chosenListSetting(node, '_delimiter', recordDelimiter);
}

function chosenListSetting(node: object, key: '_delimiter' | '_separator', read: (holder: RecordPosition) => number | undefined): unknown {
	const own = (dataOf(node) as Record<string, unknown>)[key];
	return own !== undefined || !isRecordPosition(node) ? own : read(node);
}

export interface RefusedSlot {
	readonly storageKey: string;
	readonly accessor: string;
	readonly error: Error;
}

export function slotValuesOf(node: object, rows: readonly QuerySlotEntry[], refused?: (slot: RefusedSlot) => void): [storageKey: string, value: unknown][] {
	if (opaqueText(node) !== undefined) return [];
	const members = node as Record<string, unknown>;
	const values = rows.flatMap(([accessor, , , storageKey, , blank]): [string, unknown][] => {
		const stored = (value: unknown): unknown => (blank === true ? blankArmStored(value) : value);
		const read = slotReader(node, accessor);
		if (typeof read !== 'function' || read.length !== 0) {
			if (Object.hasOwn(node, storageKey)) throw new Error(`a node of kind ${String(members.$type)} stores ${storageKey}, but has no reader ${accessor}()`);
			return [];
		}
		if (refused === undefined) return [[storageKey, stored((read as () => unknown).call(node))]];
		try {
			return [[storageKey, stored((read as () => unknown).call(node))]];
		} catch (error) {
			refused({ storageKey, accessor, error: error as Error });
			return [];
		}
	});
	const delimiter = chosenDelimiterOf(node);
	if (typeof delimiter === 'number') values.push(['_delimiter', delimiter]);
	const chosen = chosenSeparatorOf(node);
	if (typeof chosen === 'number') values.push(['_separator', chosen]);
	return values;
}

export function builtInputs(node: object): BuilderInputs {
	const tables = slotTablesOf(node);
	if (tables === undefined) throw new Error('a built row reads a node an engine built or parsed');
	const kind = (node as { readonly $type: number }).$type;
	refusePartOfOpaque(node, () => false);
	const inputs = builderInputs(tables.querySlots[kind] ?? [], tables.structure[kind], (accessor) => {
		const read = slotReader(node, accessor);
		return typeof read === 'function' ? listed((read as () => unknown).call(node)) : undefined;
	});
	const settings = listSettingsOf(node);
	return settings === undefined ? inputs : { ...inputs, options: { ...inputs.options, ...settings } };
}

export function listSettingsOf(node: object): Readonly<Record<string, unknown>> | undefined {
	const settings = Object.entries({ delimiter: chosenDelimiterOf(node), separator: chosenSeparatorOf(node) }).filter(([, value]) => value !== undefined);
	return settings.length === 0 ? undefined : Object.fromEntries(settings);
}

function listed(value: unknown): unknown {
	if (value === null || typeof value !== 'object' || Array.isArray(value) || typeof (value as { readonly $type?: unknown }).$type === 'number') return value;
	return Symbol.iterator in value ? [...(value as Iterable<unknown>)] : value;
}

export function treeOfNode(node: object): TreeHandle | undefined {
	return isRecordPosition(node) ? node.$tree : (arenaRefOf(node)?.arena.tree ?? treeOf(node));
}

export function nativeSlotReader(node: object, accessor: string): ((this: object) => unknown) | undefined {
	if (isRecordPosition(node)) return treeNativeSlots(node.$tree)?.[node.$type]?.[accessor];
	const tables = isObjectNode(node) ? (node[HANDLE] as TreeEngineHandle | undefined) : undefined;
	const kind = (node as { readonly $type: number }).$type;
	if (tables?.nativeSlots?.[kind]?.[accessor] === undefined) return undefined;
	const row = tables.querySlots[kind]?.find(([name]) => name === accessor);
	return row && (() => storedSlotRead(node, accessor, row[3]));
}

export function slotItems(node: object, accessor: string): readonly unknown[] {
	if (opaqueText(node) !== undefined) return [];
	const read = slotReader(node, accessor);
	const value = typeof read === 'function' ? (read as () => unknown).call(node) : read;
	return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

export function slotReader(node: object, accessor: string): unknown {
	return nativeSlotReader(node, accessor) ?? (node as Record<string, unknown>)[accessor];
}

export function engineSlotsOf(node: object): (kind: number) => readonly QuerySlotEntry[] {
	const tree = treeOfNode(node);
	const table = tree === undefined ? undefined : treeSlotTable(tree);
	return (kind) => table?.[kind] ?? [];
}

export function storedSlotValues(
	node: object,
	slotsOf: (kind: number) => readonly QuerySlotEntry[] = engineSlotsOf(node),
	refused?: (slot: RefusedSlot) => void
): [storageKey: string, value: unknown][] {
	if (opaqueText(dataOf(node)) !== undefined) return [];
	if (isRecordPosition(node)) return slotValuesOf(node, slotsOf((node as { readonly $type: number }).$type), refused);
	const data = dataOf(node) as Readonly<Record<string, unknown>>;
	const stored = Object.keys(data).filter(isStorageKey).map((key): [string, unknown] => [key, data[key]]);
	const kind = (node as { readonly $type?: unknown }).$type;
	if (typeof kind !== 'number' || !stored.some(([, value]) => typeof value === 'string')) return stored;
	const spellings = new Map(slotsOf(kind).flatMap((row) => (row[6] === undefined ? [] : [[row[3], row[6]] as const])));
	return spellings.size === 0 ? stored : stored.map(([key, value]) => [key, spelledMember(value, spellings.get(key))]);
}
