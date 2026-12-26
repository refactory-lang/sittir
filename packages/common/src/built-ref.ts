import type { Arena, BuiltText } from './built-arena.ts';
import { isHandle, refuseExpiredLink, RELEASE_COUNT, type LeafHandle, type LeafSite } from './handle.ts';
import type { ChunkWords } from './read.ts';
import type { TreeHandle } from './read.ts';

export interface ArenaRecordRef {
	readonly arena: Arena;
	readonly at: number;
	readonly text?: undefined;
}

export interface BuiltLeafRef {
	readonly arena: Arena;
	readonly at?: undefined;
	readonly text: BuiltText;
}

export type ArenaRef = ArenaRecordRef | BuiltLeafRef;

export function handleArenaOf(value: unknown): Arena | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const arena = (value as { readonly $tree?: TreeHandle }).$tree?.arena;
	return arena !== undefined && isHandle(value) ? arena : undefined;
}

export function liveRecordAt(value: object, arena: Arena): number | undefined {
	return typeof (value as { readonly $at?: unknown }).$at === 'number' ? arena.liveAt(value) : undefined;
}

export function arenaRefOf(value: unknown): ArenaRef | undefined {
	const arena = handleArenaOf(value);
	if (arena === undefined) return undefined;
	const at = liveRecordAt(value as object, arena);
	if (at !== undefined) return { arena, at };
	const text = (value as { readonly $textRef?: BuiltText }).$textRef;
	return text === undefined ? undefined : { arena, text };
}

export function builtLeafOf(value: unknown): BuiltLeafRef | undefined {
	const ref = arenaRefOf(value);
	return ref?.text === undefined ? undefined : ref;
}

const ITEM_RADIX = 2 ** 14;
const WORD_RADIX = 2 ** 7;
const WORD_UNIT = 2 ** 32;
const ITEM_UNIT = WORD_UNIT * WORD_RADIX;

export function packSite(holder: number, word: number, item: number): LeafSite {
	return word < WORD_RADIX && item < ITEM_RADIX ? holder + word * WORD_UNIT + item * ITEM_UNIT : [holder, word, item];
}

function holderAt(site: LeafSite): number {
	return typeof site === 'number' ? site >>> 0 : site[0]!;
}

export function leafIsLive(site: LeafSite, words: ChunkWords, arena: Arena): boolean {
	return arena.holdsView(holderAt(site), words);
}

export function refuseReleasedLeaf(leaf: LeafHandle, arena: Arena): void {
	const count = arena.releaseCount;
	if (leaf[RELEASE_COUNT] === count) return;
	const { $site: site, $words: words } = leaf;
	refuseExpiredLink(leaf.$link);
	if (site !== undefined && words !== undefined) arena.refuseReleasedRead(holderAt(site), words);
	leaf[RELEASE_COUNT] = count;
}

function wordAt(site: LeafSite): number {
	return typeof site === 'number' ? Math.floor(site / WORD_UNIT) % WORD_RADIX : site[1]!;
}

function itemAt(site: LeafSite): number {
	return typeof site === 'number' ? Math.floor(site / ITEM_UNIT) : site[2]!;
}

export function sameLeafSite(site: LeafSite, other: LeafSite): boolean {
	return holderAt(site) === holderAt(other) && wordAt(site) === wordAt(other) && itemAt(site) === itemAt(other);
}

export function siteOf(site: LeafSite): readonly number[] {
	return typeof site === 'number' ? [holderAt(site), wordAt(site), itemAt(site)] : site;
}
