import type { NodeCoordinate, NodeLayout } from '@sittir/types';
import { packSite, sameLeafSite } from './built-ref.ts';
import type { LeafSite } from './handle.ts';
import type { TreeHandle } from './read.ts';
import type { CellSite } from './record-cell.ts';
import { treeTokenOf } from './tree-token.ts';

interface Addressed {
	readonly $type?: unknown;
	readonly $tree?: TreeHandle;
	readonly $at?: number;
	readonly $site?: LeafSite;
	readonly $words?: object;
	readonly $_layout?: NodeLayout;
}

type Named = NodeCoordinate & { readonly $node?: number; readonly $site?: CellSite };

function sameCoordinate(at: Named, other: Named): boolean {
	if (at.$node === undefined || other.$node === undefined) return at.$node === other.$node && at.$treeHandle === other.$treeHandle;
	if (at.$node !== other.$node) return false;
	const site = at.$site;
	const otherSite = other.$site;
	if (site === undefined || otherSite === undefined) return site === otherSite;
	return site[0] === otherSite[0] && site[1] === otherSite[1];
}

function sameCapturedSite(leaf: Addressed, site: LeafSite, read: Addressed): boolean {
	if (leaf.$words === undefined || leaf.$tree?.token === undefined || read.$at !== undefined || leaf.$tree.token !== treeTokenOf(read)) return false;
	const at = read.$_layout?.at as Named | undefined;
	return at?.$node !== undefined && at.$site !== undefined && sameLeafSite(site, packSite(at.$node, at.$site[0], at.$site[1]));
}

/**
 * Whether `other` is the node `this` is, by address: the same engine's node at the same record, leaf site or
 * tree row, of the same kind. Reads no record and allocates nothing, so it answers for a released node too.
 * A view kept past the free of the chunk its record was in never equals the node a later chunk holds at
 * its address. A node no read or arena places has no address, and equals only itself.
 *
 * @param other - Any value.
 * @returns `true` for `this` itself and for another view of the node `this` is.
 */
export function nodeEquals(this: object, other: unknown): boolean {
	if (other === this) return true;
	if (other === null || typeof other !== 'object' || (other as { readonly $equals?: unknown }).$equals !== nodeEquals) return false;
	const self = this as Addressed;
	const node = other as Addressed;
	if (self.$type !== node.$type || self.$words !== node.$words) return false;
	if (self.$site !== undefined && node.$site === undefined) return sameCapturedSite(self, self.$site, node);
	if (node.$site !== undefined && self.$site === undefined) return sameCapturedSite(node, node.$site, self);
	const tree = treeTokenOf(self) ?? self.$tree;
	if (tree === undefined || tree !== (treeTokenOf(node) ?? node.$tree)) return false;
	if (self.$at !== undefined || node.$at !== undefined) return self.$at === node.$at;
	if (self.$site !== undefined || node.$site !== undefined) return self.$site !== undefined && node.$site !== undefined && sameLeafSite(self.$site, node.$site);
	const at = self.$_layout?.at as Named | undefined;
	const otherAt = node.$_layout?.at as Named | undefined;
	return at !== undefined && otherAt !== undefined && sameCoordinate(at, otherAt);
}
