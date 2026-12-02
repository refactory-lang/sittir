import type { Arena, BuiltText } from './built-arena.ts';
import { isHandle, type LeafHandle, type LeafSite } from './handle.ts';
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
	const at = (value as { readonly $at?: unknown }).$at;
	return typeof at === 'number' ? arena.liveAt(value, at) : undefined;
}
export function arenaRefOf(value: unknown): ArenaRef | undefined {
	const arena = handleArenaOf(value);
	if (arena === undefined) return undefined;
	const at = liveRecordAt(value as object, arena);
	if (at !== undefined) return { arena, at };
	const text = (value as { readonly $entry?: BuiltText }).$entry;
	return text === undefined ? undefined : { arena, text };
}

export function builtLeafOf(value: unknown): BuiltLeafRef | undefined {
	const ref = arenaRefOf(value);
	return ref?.text === undefined ? undefined : ref;
}

const ITEM_RADIX = 2 ** 14;
const WORD_RADIX = 2 ** 7;
const HOLDER_RADIX = ITEM_RADIX * WORD_RADIX;

export function packSite(holder: number, word: number, item: number): LeafSite {
	return word < WORD_RADIX && item < ITEM_RADIX ? holder * HOLDER_RADIX + word * ITEM_RADIX + item : [holder, word, item];
}

function holderAt(site: LeafSite): number {
	return typeof site === 'number' ? Math.floor(site / HOLDER_RADIX) : site[0]!;
}

export function refuseReleasedLeaf(leaf: LeafHandle, arena: Arena): void {
	const { $site: site, $words: words } = leaf;
	if (site !== undefined && words !== undefined) arena.refuseReleasedRead(holderAt(site), words);
}

function wordAt(site: LeafSite): number {
	return typeof site === 'number' ? Math.floor(site / ITEM_RADIX) % WORD_RADIX : site[1]!;
}

function itemAt(site: LeafSite): number {
	return typeof site === 'number' ? site % ITEM_RADIX : site[2]!;
}

export function sameLeafSite(site: LeafSite, other: LeafSite): boolean {
	return holderAt(site) === holderAt(other) && wordAt(site) === wordAt(other) && itemAt(site) === itemAt(other);
}

export function siteOf(site: LeafSite): readonly number[] {
	return typeof site === 'number' ? [Math.floor(site / HOLDER_RADIX), Math.floor(site / ITEM_RADIX) % WORD_RADIX, site % ITEM_RADIX] : site;
}
