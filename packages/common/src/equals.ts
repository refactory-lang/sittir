import type { NodeCoordinate, NodeLayout } from '@sittir/types';
import { placedAt, sameLeafSite } from './built-ref.ts';
import type { LeafSite } from './handle.ts';
import type { CellSite } from './record-cell.ts';
import { treeTokenOf } from './tree-token.ts';

interface Addressed {
	readonly $type?: unknown;
	readonly $tree?: object;
	readonly $at?: number;
	readonly $site?: LeafSite;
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

function sameBuiltLeaf(leaf: Addressed, other: Addressed): boolean {
	if (leaf.$site !== undefined && other.$site !== undefined) return sameLeafSite(leaf.$site, other.$site);
	return leaf.$site === undefined ? placedAt(leaf, other.$site!) : placedAt(other, leaf.$site);
}

/**
 * Whether `other` is the node `this` is, by address: the same engine's node at the same record, leaf site or
 * tree row, of the same kind. Reads no record and allocates nothing, so it answers for a released node too.
 * A node no read or arena places has no address, and equals only itself.
 *
 * @param other - Any value.
 * @returns `true` for `this` itself and for another view of the node `this` is.
 */
export function nodeEquals(this: object, other: unknown): boolean {
	if (other === this) return true;
	if (other === null || typeof other !== 'object' || (other as { readonly $equals?: unknown }).$equals !== nodeEquals) return false;
	const self = this as Addressed;
	const node = other as Addressed;
	const tree = treeTokenOf(self) ?? self.$tree;
	if (tree === undefined || self.$type !== node.$type || tree !== (treeTokenOf(node) ?? node.$tree)) return false;
	if (self.$at !== undefined || node.$at !== undefined) return self.$at === node.$at;
	if (self.$site !== undefined || node.$site !== undefined) return sameBuiltLeaf(self, node);
	const at = self.$_layout?.at as Named | undefined;
	const otherAt = node.$_layout?.at as Named | undefined;
	return at !== undefined && otherAt !== undefined && sameCoordinate(at, otherAt);
}
