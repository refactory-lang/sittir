import type { NodeCoordinate, NodeLayout } from '@sittir/types';
import { leafIsLive, sameLeafSite } from './built-ref.ts';
import { isExpired, LINK, resolveRoot, SELF, type LeafSite, type Link } from './handle.ts';
import type { ChunkWords, TreeHandle } from './read.ts';
import type { CellSite } from './record-cell.ts';
import { treeOf, treeTokenOf } from './tree-token.ts';

interface Addressed {
	readonly $type?: unknown;
	readonly $tree?: TreeHandle;
	readonly $at?: number;
	readonly $site?: LeafSite;
	readonly $words?: ChunkWords;
	readonly $_layout?: NodeLayout;
	readonly $link?: Link | null;
	readonly [SELF]?: object;
}

type Named = NodeCoordinate & { readonly $node?: number; readonly $site?: CellSite; readonly [LINK]?: Link | null };

function sameCoordinate(at: Named, other: Named): boolean {
	if (at.$node === undefined || other.$node === undefined) return at.$node === other.$node && at.$treeHandle === other.$treeHandle;
	if (at.$node !== other.$node) return false;
	const site = at.$site;
	const otherSite = other.$site;
	if (site === undefined || otherSite === undefined) return site === otherSite;
	return site[0] === otherSite[0] && site[1] === otherSite[1];
}

function hasExpired(node: Addressed): boolean {
	const link = (node.$tree === undefined ? undefined : node.$link) ?? (node.$_layout?.at as Named | undefined)?.[LINK];
	return link != null && isExpired(link);
}

function liveView(node: Addressed, at: number | undefined, words: ChunkWords | undefined): boolean {
	const arena = (node.$tree ?? treeOf(node))?.arena;
	return arena === undefined || at === undefined || words === undefined || arena.holdsView(at, words);
}

/**
 * Whether `other` is the node `this` is, by address: the same engine's node at the same record, leaf site or
 * tree row, of the same kind. Allocates nothing and never throws. A copy of a node carries the original's
 * self-pointer (`SELF`), so it equals nothing but itself. In arena storage a view of a released record, of a
 * freed chunk or of a disposed engine equals only itself (`Arena.holdsView`), and a view kept past the free of
 * the chunk its record was in never equals the node a later chunk holds at its address; object storage
 * ignores expiry. A node no read or arena places has no address, and equals only itself.
 *
 * @param other - Any value.
 * @returns `true` for `this` itself and for another view of the node `this` is.
 */
export function nodeEquals(this: object, other: unknown): boolean {
	if (other === this) return true;
	if (other === null || typeof other !== 'object' || (other as { readonly $equals?: unknown }).$equals !== nodeEquals) return false;
	const self = this as Addressed;
	const node = other as Addressed;
	if (self[SELF] !== self || node[SELF] !== node) return false;
	resolveRoot(self);
	resolveRoot(node);
	return isSameNode(self, node) && !hasExpired(self) && !hasExpired(node);
}

function isSameNode(self: Addressed, node: Addressed): boolean {
	const tree = treeTokenOf(self) ?? self.$tree;
	if (tree === undefined || self.$type !== node.$type || self.$words !== node.$words || tree !== (treeTokenOf(node) ?? node.$tree)) return false;
	if (self.$at !== undefined || node.$at !== undefined) return self.$at === node.$at && liveView(self, self.$at, self.$words);
	if (self.$site !== undefined || node.$site !== undefined) {
		if (self.$site === undefined || node.$site === undefined || !sameLeafSite(self.$site, node.$site)) return false;
		const arena = (self.$tree ?? treeOf(self))?.arena;
		return arena === undefined || self.$words === undefined || leafIsLive(self.$site, self.$words, arena);
	}
	const at = self.$_layout?.at as Named | undefined;
	const otherAt = node.$_layout?.at as Named | undefined;
	return at !== undefined && otherAt !== undefined && sameCoordinate(at, otherAt) && liveView(self, at.$node, self.$words);
}
