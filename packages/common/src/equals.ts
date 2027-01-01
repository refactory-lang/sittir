import type { NodeCoordinate, NodeLayout } from '@semmetree/types';
import { leafIsLive, sameLeafSite } from './built-ref.ts';
import { dataOf, isExpired, isObjectNode, LINK, RECEIVER, resolveRoot, SELF, type LeafSite, type Link, type Received } from './handle.ts';
import type { TreeHandle } from './read.ts';
import type { CellSite } from './record-cell.ts';
import { treeOf, treeTokenOf } from './tree-token.ts';

interface Addressed {
	readonly $type?: unknown;
	readonly $tree?: TreeHandle;
	readonly $at?: number;
	readonly $site?: LeafSite;
	readonly $link?: Link | null;
	readonly $trivia?: Received<object>;
	readonly [SELF]?: object;
}

interface Placed {
	readonly $allocation?: number;
	readonly $_layout?: NodeLayout;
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

const originalOf = (node: Addressed): object | undefined => node[SELF] ?? node.$trivia?.[RECEIVER];

const coordinateIn = (node: Addressed): Named | undefined => (dataOf(node) as Placed).$_layout?.at as Named | undefined;

function hasExpired(node: Addressed): boolean {
	const link = (node.$tree === undefined ? undefined : node.$link) ?? coordinateIn(node)?.[LINK];
	return link != null && isExpired(link);
}

function liveView(node: Addressed, at: number | undefined, allocation: number | undefined): boolean {
	const arena = (node.$tree ?? treeOf(node))?.arena;
	return arena === undefined || at === undefined || allocation === undefined || arena.holdsView(at, allocation);
}

/**
 * Whether `other` is the node `this` is, by address: the same engine's node at the same record, leaf site or
 * tree row, of the same kind, or in object storage a view of the same data. Allocates nothing and never throws. A
 * copy of a node still names the original (`originalOf`), so it equals nothing but itself. In arena storage a
 * view of a released record, of a freed chunk or of a disposed engine equals only itself (`Arena.holdsView`), and a
 * view kept past the free of the chunk its record was in never equals the node a later chunk holds at its address;
 * object storage ignores expiry.
 *
 * @param other - Any value.
 * @returns `true` for `this` itself and for another view of the node `this` is.
 */
export function nodeEquals(this: object, other: unknown): boolean {
	if (other === this) return true;
	if (other === null || typeof other !== 'object' || (other as { readonly $equals?: unknown }).$equals !== nodeEquals) return false;
	const self = this as Addressed;
	const node = other as Addressed;
	if (originalOf(self) !== self || originalOf(node) !== node) return false;
	if (dataOf(self) === dataOf(node)) return true;
	if (!isObjectNode(self)) resolveRoot(self);
	if (!isObjectNode(node)) resolveRoot(node);
	return isSameNode(self, node) && !hasExpired(self) && !hasExpired(node);
}

function isSameNode(self: Addressed, node: Addressed): boolean {
	const tree = treeTokenOf(self) ?? self.$tree;
	const { $allocation: allocation } = dataOf(self) as Placed;
	if (tree === undefined || self.$type !== node.$type || allocation !== (dataOf(node) as Placed).$allocation || tree !== (treeTokenOf(node) ?? node.$tree)) return false;
	if (self.$at !== undefined || node.$at !== undefined) return self.$at === node.$at && liveView(self, self.$at, allocation);
	if (self.$site !== undefined || node.$site !== undefined) {
		if (self.$site === undefined || node.$site === undefined || !sameLeafSite(self.$site, node.$site)) return false;
		const arena = (self.$tree ?? treeOf(self))?.arena;
		return arena === undefined || allocation === undefined || leafIsLive(self.$site, allocation, arena);
	}
	const at = coordinateIn(self);
	const otherAt = coordinateIn(node);
	return at !== undefined && otherAt !== undefined && sameCoordinate(at, otherAt) && liveView(self, at.$node, allocation);
}
