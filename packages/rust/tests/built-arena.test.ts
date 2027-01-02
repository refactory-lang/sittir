import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { Arena, builtCell, cellFormatOf, chunkOf, decodeCell, unitCell, wordOf } from '@semmetree/common/engine';
import {
	Delimiter,
	builtRecordOf,
	childSlot,
	handleDispose,
	leafLiteral,
	positionAllocation,
	storeCell,
	storeList
} from '@semmetree/common/utils';
import { grantBuilderBytes, patchCell, type ArenaChunk, type BuiltDraft } from '../../common/src/built-arena.ts';
import type { RecordHandle } from '../../common/src/handle.ts';
import { arenaRefOf, packSite, siteOf } from '../../common/src/built-ref.ts';
import { nameEdit, namesIn, PLAIN_KINDS } from '../../common/src/node-data.ts';
import { decodeBuiltSide, sideUnderRows } from '../../common/src/record-cell.ts';
import { decodeTextRef } from '../../common/src/text-ref.ts';
import { languageSlotsOf } from '../../common/tests/support/language-slots.ts';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';
import { recordWordsOf, writtenChunksOf } from '../../common/src/built-arena.ts';

const backend = getActiveBackend();
const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;
type Records = ConstructorParameters<typeof Arena>[0];
const noRead = (): never => {
	throw new Error('no read wrote into this arena');
};
const NO_READS: Pick<
	Records,
	'read' | 'parse' | 'query' | 'snapshotLayouts' | 'slotLayouts' | 'slotSeparator' | 'sideOwners'
> = {
	read: () => undefined,
	parse: noRead,
	query: { descendants: noRead, planHolds: noRead },
	snapshotLayouts: noRead,
	slotLayouts: noRead,
	slotSeparator: noRead,
	sideOwners: noRead
};
type Views = ConstructorParameters<typeof Arena>[3];
const NO_VIEWS: Views = { words: {}, places: {}, leaves: {} };

const metaBytes = (words: number): number => {
	const blocks = Math.ceil(words / 64);
	return 8 + blocks * 8 + Math.ceil(blocks / 2) * 4 + Math.ceil(words / 2);
};

const stringMeta = (bytes: number): Uint8Array => {
	const slots = Math.ceil(bytes / 8);
	const meta = new Uint8Array(12 + Math.ceil(slots / 2) * 4);
	new Uint32Array(meta.buffer)[2] = slots;
	return meta;
};

const textRefMeta = (words: number): Uint8Array => new Uint8Array(8 + Math.ceil(words / 32) * 4);

function chunksOf() {
	let made = 0;
	return {
		words: (length: number) => ({
			chunk: ++made,
			allocation: 1,
			data: new Uint32Array(length),
			meta: new Uint8Array(metaBytes(length)),
			freed: []
		}),
		bytes: (least: number) => ({
			chunk: ++made,
			allocation: 1,
			data: new Uint8Array(Math.max(least, 1024)),
			meta: stringMeta(Math.max(least, 1024)),
			freed: []
		}),
		textRefs: (least: number) => ({
			chunk: ++made,
			allocation: 1,
			data: new Uint32Array(Math.max(least, 256)),
			meta: textRefMeta(Math.max(least, 256)),
			freed: []
		})
	};
}

const decoder = new TextDecoder();
type Builder = Omit<Records, 'entryText'> & { readonly bytes: (least: number) => ArenaChunk<Uint8Array> };

function granted(records: Builder): Records {
	const { bytes, ...rest } = records;
	const strings = new Map<number, Uint8Array>();
	const entryText = (entry: number): string => {
		const data = strings.get(chunkOf(entry, format!))!;
		const at = wordOf(entry, format!);
		const start = at + format!.sourceEntry.headBytes;
		return decoder.decode(data.subarray(start, start + new DataView(data.buffer, data.byteOffset).getUint32(at, true)));
	};
	return grantBuilderBytes({ ...rest, entryText }, (least) => {
		const made = bytes(least);
		strings.set(made.chunk, made.data);
		return made;
	});
}

const engineHandle = (current: object = {}): never =>
	({ current, settle: <T>(node: T): T => node, hydrate: () => undefined, slots: languageSlotsOf({}), structure: {} }) as never;

const arenaOf = (
	views: Views = NO_VIEWS,
	chunks: Pick<Builder, 'words' | 'bytes' | 'textRefs'> = chunksOf(),
	read: Records['read'] = NO_READS.read,
	calls: Partial<Pick<Records, 'copy' | 'release'>> = {}
): Arena =>
	new Arena(
		granted({
			format: format!,
			owner: {},
			kinds: PLAIN_KINDS,
			...chunks,
			bump: () => undefined,
			copy: () => 0,
			copiedChanged: () => [],
			standing: () => [],
			release: () => [],
			reserve: () => undefined,
			cross: () => undefined,
			crossKeepingFailure: () => undefined,
			onFreed: () => undefined,
			drainLater: () => {},
			...NO_READS,
			read,
			...calls
		}),
		(data) => ({ ...data, $allocation: positionAllocation(data as never), [Symbol.dispose]: handleDispose }),
		engineHandle(),
		views
	);

const placed = (arena: Arena, node: object, words: number): number[] => {
	const at = builtRecordOf(node, arena)!;
	return Array.from(recordWordsOf(arena).words(at, words).subarray(wordOf(at, format!), wordOf(at, format!) + words));
};

describe('a built arena', () => {
	it('never allocates address 0, and gives each record its kind and no side record', () => {
		const arena = arenaOf();
		const first = arena.draft(7, 4);
		first.data[first.base + 3] = 5;
		const node = arena.view(first);
		expect(builtRecordOf(node, arena)).not.toBe(0);
		expect(placed(arena, node, 4)).toEqual([7, 0, 0, 5]);
		const second = arena.draft(8, 4);
		expect(Array.from(second.data.subarray(second.base, second.base + 4))).toEqual([8, 0, 0, 0]);
	});

	it('writes a draft in place, so its handle names the address it was drafted at', () => {
		const arena = arenaOf();
		const record = arena.draft(9, 7);
		const child = arena.view(arena.draft(4, 2));
		storeCell(arena, record, 2, child);
		const at = builtRecordOf(arena.view(record), arena)!;
		expect(at).toBe(record.at);
		const cell = decodeCell(recordWordsOf(arena), recordWordsOf(arena).words(at, 7)[wordOf(at, format!) + 2]!);
		expect(cell.form === 'child' && cell.at).toBe(builtRecordOf(child, arena));
	});

	it('gives each draft words of its own, which no later draft shares', () => {
		const arena = arenaOf();
		const outer = arena.draft(9, 7);
		const inner = arena.draft(4, 2);
		const next = arena.draft(8, 3);
		inner.data[inner.base + 1] = 7;
		outer.data[outer.base + 3] = 5;
		next.data[next.base + 2] = 6;
		const innerNode = arena.view(inner);
		expect(placed(arena, arena.view(outer), 7)).toEqual([9, 0, 0, 5, 0, 0, 0]);
		expect(placed(arena, arena.view(next), 3)).toEqual([8, 0, 6]);
		expect(placed(arena, innerNode, 2)).toEqual([4, 7]);
		const first = arena.draft(7, 4);
		for (let n = 0; n < 3000; n++) arena.view(arena.draft(1, 3));
		const wide = arena.draft(6, 5000);
		first.data[first.base + 3] = 5;
		expect(placed(arena, arena.view(first), 4)).toEqual([7, 0, 0, 5]);
		expect(placed(arena, arena.view(wide), 5000).slice(0, 4)).toEqual([6, 0, 0, 0]);
	});

	it("reads a read's records in a chunk number a freed builder chunk had", () => {
		let made = 0;
		const words = (length: number) => ({
			chunk: ++made,
			allocation: 1,
			data: new Uint32Array(length),
			meta: new Uint8Array(metaBytes(length)),
			freed: made === 2 ? [1] : []
		});
		const record = new Uint32Array(2 ** format!.chunkShift);
		const read = { data: record, meta: new Uint8Array(metaBytes(record.length)), allocation: 1 };
		const arena = new Arena(
			granted({
				format: format!,
				owner: {},
				kinds: PLAIN_KINDS,
				...chunksOf(),
				words,
				bump: () => undefined,
				copy: () => 0,
				copiedChanged: () => [],
			standing: () => [],
				release: () => [],
				reserve: () => undefined,
				cross: () => undefined,
				crossKeepingFailure: () => undefined,
				onFreed: () => undefined,
				drainLater: () => {},
				...NO_READS,
				read: (chunk: number) => (made === 2 && chunk === 1 ? read : undefined)
			}),
			(data) => ({ ...data, $allocation: positionAllocation(data as never), [Symbol.dispose]: handleDispose }),
			engineHandle(),
			NO_VIEWS
		);
		const wide = 2 ** format!.chunkShift + 1;
		const at = (arena.view(arena.draft(7, wide)) as { readonly $at: number }).$at;
		expect(chunkOf(at, format!)).toBe(1);
		arena.draft(8, wide);
		expect(recordWordsOf(arena).words(at, 4)).toBe(record);
		expect(arena.holdsRecords(1)).toBe(true);
	});

	it('refuses a handle whose chunk was freed and its number given to a new chunk, and releases nothing through it', () => {
		const released: number[] = [];
		let first: Uint32Array<ArrayBuffer> | undefined;
		const words = (length: number) => {
			const data = new Uint32Array(length);
			const freed = first === undefined ? [] : [1];
			if (first !== undefined) structuredClone(first.buffer, { transfer: [first.buffer] });
			const allocation = first === undefined ? 1 : 2;
			first ??= data;
			return { chunk: 1, allocation, data, meta: new Uint8Array(metaBytes(length)), freed };
		};
		const arena = new Arena(
			granted({
				format: format!,
				owner: {},
				kinds: PLAIN_KINDS,
				...chunksOf(),
				words,
				bump: () => undefined,
				copy: () => 0,
				copiedChanged: () => [],
			standing: () => [],
				release: (at: number) => (released.push(at), []),
				reserve: () => undefined,
				cross: () => undefined,
				crossKeepingFailure: () => undefined,
				onFreed: () => undefined,
				drainLater: () => {},
				...NO_READS
			}),
			(data) => ({ ...data, $allocation: positionAllocation(data as never), [Symbol.dispose]: handleDispose }),
			engineHandle({ render: () => '' }),
			NO_VIEWS
		);
		const wide = 2 ** format!.chunkShift + 1;
		const stale = arena.view(arena.draft(7, wide));
		const fresh = arena.view(arena.draft(8, wide));
		expect(builtRecordOf(fresh, arena)).toBe((stale as { readonly $at: number }).$at);
		expect(() => builtRecordOf(stale, arena)).toThrow('the chunk its record was in is freed');
		arena.releaseHandle(stale);
		expect(released).toEqual([]);
		arena.releaseHandle(fresh);
		expect(released).toEqual([(fresh as { readonly $at: number }).$at]);
	});

	it('forgets which record a node was made from once the chunk of that record is freed and its number given to a new chunk', () => {
		let made = 0;
		const words = (length: number) => ({
			chunk: 1,
			allocation: ++made,
			data: new Uint32Array(length),
			meta: new Uint8Array(metaBytes(length)),
			freed: made === 1 ? [] : [1]
		});
		const arena = arenaOf(NO_VIEWS, { ...chunksOf(), words });
		const wide = 2 ** format!.chunkShift + 1;
		const { source } = namesIn(arena);
		const [first, edited] = [arena.view(arena.draft(7, wide)), {}];
		nameEdit(edited, first);
		expect(source.given(edited)).toBe(source.held(first));
		const next = arena.view(arena.draft(7, wide));
		expect((next as { readonly $at: number }).$at).toBe((first as { readonly $at: number }).$at);
		expect(source.given(edited)).not.toBe(source.held(next));
	});

	it('keeps every outstanding draft whole', () => {
		const arena = arenaOf();
		const outstanding = arena.draft(9, 3);
		const next = arena.draft(8, 3);
		outstanding.data[outstanding.base + 2] = 5;
		expect(placed(arena, arena.view(outstanding), 3)).toEqual([9, 0, 5]);
		expect(placed(arena, arena.view(next), 3)).toEqual([8, 0, 0]);
	});

	it('grows its shared chunks by doubling, and gives a run past a chunk its own', () => {
		const arena = arenaOf();
		const sizes = new Set<number>();
		let previous = -1;
		for (let n = 0; n < 5000; n++) {
			const place = arena.run(2);
			const chunk = chunkOf(place.at, format!);
			if (chunk !== previous) sizes.add(place.data.length);
			previous = chunk;
		}
		expect([...sizes]).toEqual([1024, 2048, 4096, 8192]);
		const limit = 2 ** format!.chunkShift;
		const own = arena.run(limit);
		expect(wordOf(own.at, format!)).toBe(0);
		expect(own.data.length).toBe(limit + 1);
		expect(chunkOf(arena.run(2).at, format!)).toBe(previous);
	});

	it("crosses the releases waiting before an update's first write, and the update's own before it returns", () => {
		const steps: string[] = [];
		const arena = new Arena(
			granted({
				format: format!,
				owner: {},
				kinds: PLAIN_KINDS,
				...chunksOf(),
				bump: () => undefined,
				copy: () => 0,
				copiedChanged: () => [],
			standing: () => [],
				release: () => [],
				reserve: () => undefined,
				cross: () => void steps.push('cross'),
				crossKeepingFailure: () => undefined,
				onFreed: () => undefined,
				drainLater: () => {},
				...NO_READS
			}),
			(data) => data,
			engineHandle(),
			NO_VIEWS
		);
		const made = arena.updating({ start: { scope: 0 } } as never, () => (steps.push('write'), 'made'));
		expect([made, steps]).toEqual(['made', ['cross', 'write', 'cross']]);
	});

	it('writes no run for an empty list, whose cell stays 0', () => {
		const arena = arenaOf();
		const record = arena.draft(9, 4);
		const before = writtenChunksOf(arena).words.map((chunk) => chunk.length);
		storeList(arena, record, 2, []);
		expect(record.data[record.base + 2]).toBe(0);
		expect(writtenChunksOf(arena).words.map((chunk) => chunk.length)).toEqual(before);
	});

	it('interns a pool entry per text and writes a whole TextRef for each placement, and reads its kind and text back by address', () => {
		const arena = arenaOf();
		const fieldsOf = (at: number) => decodeTextRef(recordWordsOf(arena).textRefs(at)!, wordOf(at, format!), format!);
		const shared = arena.textRef(4, 'shared');
		const again = arena.textRef(4, 'shared');
		expect(again).not.toBe(shared);
		const other = arena.textRef(5, 'shared');
		const entry = arena.entry('shared');
		expect([shared, again, other].map(fieldsOf)).toEqual([4, 4, 5].map((kind) => ({ kind, entry, offset: 0, length: undefined })));
		expect([arena.textOf(shared), arena.textOf(other)]).toEqual(['shared', 'shared']);
		expect(arena.textOf(arena.textRef(4, 'héllo 🌍'))).toBe('héllo 🌍');
		expect(arena.textOf(arena.textRef(4, ''))).toBe('');
		expect(arena.textRefAt(shared)).toMatchObject({ at: shared, text: 'shared' });
	});

	it('answers a text interned before its chunk filled with its one entry, from a later chunk too', () => {
		let made = 40;
		const bytes = (least: number) => ({
			chunk: ++made,
			allocation: 1,
			data: new Uint8Array(Math.max(least, 32)),
			meta: stringMeta(Math.max(least, 32)),
			freed: []
		});
		const arena = arenaOf(NO_VIEWS, { ...chunksOf(), bytes });
		const first = arena.entry('name');
		const later = ['aaaaaaaa', 'bbbbbbbb', 'cccccccc', 'dddddddd'].map((text) => arena.entry(text));
		expect(new Set(later.map((entry) => chunkOf(entry, format!))).size).toBeGreaterThan(1);
		expect(arena.entry('name')).toBe(first);
		expect(arena.textOf(arena.textRef(4, 'name'))).toBe('name');
	});

	it("writes a pool entry at its string chunk's written mark, past the bytes another writer put there", () => {
		const data = new Uint8Array(64).fill(0xaa, 0, 8);
		const meta = stringMeta(64);
		const marks = new Uint32Array(meta.buffer);
		marks[1] = 8;
		const arena = arenaOf(NO_VIEWS, { ...chunksOf(), bytes: () => ({ chunk: 9, allocation: 1, data, meta, freed: [] }) });
		const entry = arena.entry('name');
		expect([chunkOf(entry, format!), wordOf(entry, format!)]).toEqual([9, 8]);
		expect(Array.from(data.subarray(0, 8))).toEqual(Array.from({ length: 8 }, () => 0xaa));
		expect(marks[1]).toBe(16);
		expect(arena.textOf(arena.textRef(4, 'name'))).toBe('name');
	});

	it('writes a text past a chunk of its own in place at the open chunk when that one has the room', () => {
		const limit = 2 ** format!.chunkShift;
		let made = 30;
		const bytes = (least: number) => ({
			chunk: ++made,
			allocation: 1,
			data: new Uint8Array(Math.max(least, 2 * limit + 64)),
			meta: stringMeta(Math.max(least, 2 * limit + 64)),
			freed: []
		});
		const arena = arenaOf(NO_VIEWS, { ...chunksOf(), bytes });
		arena.entry('a');
		const wide = 'x'.repeat(limit + 8);
		const entry = arena.entry(wide);
		expect([chunkOf(entry, format!), wordOf(entry, format!)]).toEqual([31, 8]);
		expect(arena.textOf(arena.textRef(4, wide))).toBe(wide);
	});

	it('asks for a string chunk with the room an entry needs, and appends to it while it has room', () => {
		let made = 20;
		const asked: number[] = [];
		const bytes = (least: number) => (
			asked.push(least), { chunk: ++made, allocation: 1, data: new Uint8Array(32), meta: stringMeta(32), freed: [] }
		);
		const arena = arenaOf(NO_VIEWS, { ...chunksOf(), bytes });
		const placed = ['aaaa', 'bbbbbbbb', 'c'.repeat(16)].map((text) => arena.entry(text));
		expect(asked).toEqual([8, 20]);
		expect(placed.map((at) => [chunkOf(at, format!), wordOf(at, format!)])).toEqual([
			[21, 0],
			[21, 8],
			[22, 0]
		]);
	});

	it("surfaces its engine's stored crossing failure at the first check that crosses, with no release of its own queued", () => {
		const stored = new Error('a stored crossing failure');
		const arena = new Arena(
			granted({
				format: format!,
				owner: {},
				kinds: PLAIN_KINDS,
				...chunksOf(),
				bump: () => undefined,
				copy: () => 0,
				copiedChanged: () => [],
			standing: () => [],
				release: () => [],
				reserve: () => undefined,
				cross: () => {
					throw stored;
				},
				crossKeepingFailure: () => undefined,
				onFreed: () => undefined,
				drainLater: () => {},
				...NO_READS
			}),
			(data) => data,
			engineHandle({ render: () => '' }),
			NO_VIEWS
		);
		expect(() => arena.refuseReleasedRead(1, -1)).toThrow(stored);
	});

	it('refuses a read past its written words', () => {
		const arena = arenaOf();
		const place = arena.run(3);
		expect(() => recordWordsOf(arena).words(place.at, 5)).toThrow(/past its arena's words/);
	});

	it('writes units, captured text and lists of them as the cell decoder reads them', () => {
		const arena = arenaOf();
		const record = arena.draft(9, 5);
		storeCell(arena, record, 2, 12);
		storeCell(arena, record, 3, 'x');
		storeList(arena, record, 4, ['a', 'b']);
		const words = record.data;
		expect(words[record.base + 2]).toBe(unitCell(12, format!));
		expect(decodeCell(recordWordsOf(arena), words[record.base + 2]!)).toEqual({ form: 'unit', kind: 12 });
		const text = decodeCell(recordWordsOf(arena), words[record.base + 3]!);
		expect(text.form === 'text' && arena.textOf(text.text)).toBe('x');
		const run = words[record.base + 4]! >>> 2;
		const items = recordWordsOf(arena).words(run, 3);
		const start = wordOf(run, format!);
		expect(items[start]).toBe(2);
		const second = decodeCell(recordWordsOf(arena), items[start + 2]!);
		expect(second.form === 'text' && arena.textOf(second.text)).toBe('b');
	});

	it('reads the edges a cell marks its site changed from the cell word', () => {
		const arena = arenaOf();
		const child = builtRecordOf(arena.view(arena.draft(4, 2)), arena)!;
		expect(decodeCell(recordWordsOf(arena), builtCell(child, 1))).toMatchObject({
			form: 'child',
			at: child,
			changed: { leading: true, trailing: false }
		});
		expect(decodeCell(recordWordsOf(arena), builtCell(child, 3))).toMatchObject({ changed: { leading: true, trailing: true } });
		expect(() => decodeCell(recordWordsOf(arena), unitCell(12, format!) | 1)).toThrow(/marks changed edges/);
	});

	it('places a leaf literal as a cell naming its kind and its interned text, and writes it no record', () => {
		const arena = arenaOf();
		const leaf = leafLiteral(4, 'name');
		expect(builtRecordOf(leaf, arena)).toBeUndefined();
		const record = arena.draft(9, 7);
		storeCell(arena, record, 2, leaf);
		const cell = decodeCell(recordWordsOf(arena), record.data[record.base + 2]!);
		expect(cell.form).toBe('leaf');
		if (cell.form !== 'leaf') return;
		expect([cell.kind, arena.textOf(cell.text), cell.changed]).toEqual([
			4,
			'name',
			{ leading: false, trailing: false }
		]);
	});

	it('packs a leaf site into a number, and keeps a site too wide to pack as its triple', () => {
		const packed = packSite(0xffffffff, 127, 16383);
		expect(typeof packed).toBe('number');
		expect(siteOf(packed)).toEqual([0xffffffff, 127, 16383]);
		expect(siteOf(packSite(5, 128, 0))).toEqual([5, 128, 0]);
		expect(siteOf(packSite(6, 2, 16384))).toEqual([6, 2, 16384]);
	});

	it('refuses a list holding a built leaf past the leaf items a list slot holds in arena storage, and takes text there', () => {
		const arena = arenaOf();
		const limit = 2 ** format!.nodeId.itemBits;
		const items: unknown[] = Array.from({ length: limit + 1 }, () => 'a');
		storeList(arena, arena.draft(9, 13), 11, items);
		items[limit] = leafLiteral(4, 'x');
		expect(() => storeList(arena, arena.draft(9, 13), 11, items)).toThrow(
			'a list slot holds a leaf at item 262144, past the 262144 leaf items a list slot holds in arena storage, whose node names give an item 18 bits; object storage holds the list'
		);
	});

	it('drafts a record of its kind at the width its builders write, and refuses a kind no builder writes', () => {
		const arena = arenaOf({ ...NO_VIEWS, words: { 9: 13 } });
		expect(arena.record(9).words).toBe(13);
		expect(() => arena.record(8)).toThrow(/no width/);
	});

	it('copies a built record with its cells, its list settings and the comments at its leaves, which a later write to it leaves alone', async () => {
		using engine = await createEngine(rust, { nodeStorage: 'arena' });
		const { build } = engine;
		const node = build.tupleExpressionElements({ delimiter: Delimiter.Trailing }, build.identifier('a'), build.identifier('b'));
		const { arena } = arenaRefOf(node)!;
		const at = builtRecordOf(node, arena)!;
		arena.writeLeafSide(at, 2, 0, 'leading', [3], node);
		const copy = arena.view(arena.copy(node, node.$type));
		const copiedAt = builtRecordOf(copy, arena)!;
		expect(copiedAt).not.toBe(at);
		const [[kind, side, run], [, ownSide, ownRun]] = [placed(arena, copy, 3), placed(arena, node, 3)] as [number[], number[]];
		expect([kind, run === ownRun]).toEqual([node.$type, false]);
		const [copiedRun, builtRun] = [run!, ownRun!].map((cell) => cell >>> 2).map((list) => Array.from(recordWordsOf(arena).words(list, 3).subarray(wordOf(list, format!), wordOf(list, format!) + 3)));
		const texts = (list: number[]) => list.slice(1).map((item) => arena.textOf(item >>> 2));
		expect([copiedRun![0], texts(copiedRun!)]).toEqual([2, texts(builtRun!)]);
		expect(copiedRun!.slice(1).filter((item) => builtRun!.includes(item))).toEqual([]);
		const under = sideUnderRows(recordWordsOf(arena), side!);
		expect([under === side, under === sideUnderRows(recordWordsOf(arena), ownSide!)]).toEqual([false, false]);
		expect(decodeBuiltSide(recordWordsOf(arena).words(under, 1), wordOf(under, format!), format!)).toEqual({ delimiter: Delimiter.Trailing, separator: undefined, slots: undefined });
		arena.writeLeafSide(at, 2, 0, 'leading', [5], node);
		expect([at, copiedAt].map((holder) => arena.leafSide(holder, 2, 0, 'leading', null))).toEqual([[5], [3]]);
	});

	it('gives back the copies a refused copy had placed', () => {
		const released: number[] = [];
		let placed: BuiltDraft | undefined;
		const arena = arenaOf({ ...NO_VIEWS, words: { 9: 4 }, places: { 9: [[2, false, '_first'], [3, false, '_second']] } }, undefined, undefined, {
			copy: (batch) => {
				batch.set([builtCell(placed!.at), format!.held.record, 0], 4);
				throw new Error('a refused copy');
			},
			release: (at) => void released.push(at)
		});
		const record = arena.record(9);
		storeCell(arena, record, 2, arena.view(arena.draft(7, 2)));
		storeCell(arena, record, 3, arena.view(arena.draft(7, 2)));
		const node = arena.view(record);
		const children = Array.from(recordWordsOf(arena).words(record.at, 4).subarray(record.base + 2, record.base + 4), (cell) => cell >>> 2);
		placed = arena.draft(7, 2);
		expect(() => arena.view(arena.copy(node, 9))).toThrow('a refused copy');
		expect(released).toEqual([placed.at]);
		for (const at of children) expect(() => arena.refuseReleased(at)).not.toThrow();
	});

	it('leaves a node to its holder when the copy for a second place is refused before it is begun', () => {
		const released: number[] = [];
		const arena = arenaOf({ ...NO_VIEWS, words: { 9: 7 }, places: { 9: [[2, false, '_item']] } }, undefined, undefined, {
			copy: () => {
				throw new Error('a refused copy');
			},
			release: (at) => void released.push(at)
		});
		const node = arena.view(arena.draft(9, 7));
		storeCell(arena, arena.record(9), 2, node);
		expect(() => storeCell(arena, arena.record(9), 2, node)).toThrow('a refused copy');
		expect(released).toEqual([]);
	});

	it.each([
		['the second', (_first: object, second: object) => second],
		['the first', (first: object, _second: object) => first]
	])('makes a node a build places in two records its place in the one the build returns: %s', (_, returned) => {
		const arena = arenaOf({ ...NO_VIEWS, words: { 9: 7 }, places: { 9: [[2, false, '_item']] } });
		const node = arena.view(arena.draft(9, 7));
		const holding = (): object => {
			const record = arena.record(9);
			storeCell(arena, record, 2, node);
			return arena.view(record);
		};
		const holder = arena.scope(() => returned(holding(), holding()));
		expect(arena.rootOfView(node)).toBe(arena.rootOfView(holder));
	});

	it('answers the handle of a record by its address', () => {
		const arena = arenaOf();
		const at = builtRecordOf(arena.view(arena.draft(4, 2)), arena)!;
		expect(builtRecordOf(arena.node(at), arena)).toBe(at);
	});

	it('refuses a child no builder of the arena made', () => {
		const arena = arenaOf();
		const record = arena.draft(9, 7);
		expect(() => storeCell(arena, record, 2, { $type: 3 })).toThrow(/its own engine built/);
		const other = arenaOf({ ...NO_VIEWS, words: { 9: 7 } });
		const child = other.view(other.draft(9, 7));
		expect(() => storeCell(arena, record, 2, child)).toThrow(/its own engine built/);
	});

	it('keeps the cell a copy of a built node sets to the text the node reads, when nothing read the node before the copy', () => {
		const arena = arenaOf({ ...NO_VIEWS, words: { 9: 3 }, places: { 9: [[2, false, '_name']] } });
		const record = arena.draft(9, 3);
		storeCell(arena, record, 2, 'x');
		const source = arena.view(record) as RecordHandle;
		const copy = arena.copy(source, 9);
		expect(childSlot(source, 2)).toBe('x');
		patchCell(arena, copy, 2, 'x');
		expect(copy.patched).toBeUndefined();
		const spelled = ([kind, side, cell]: number[]) => [kind, side, arena.textOf(cell! >>> 2)];
		expect(spelled(placed(arena, arena.view(copy), 3) as number[])).toEqual(spelled(placed(arena, source, 3) as number[]));
	});
});
