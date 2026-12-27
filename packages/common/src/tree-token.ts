import type { TreeMember, TreeToken } from '@sittir/types';
import { decodeIndex, decodeTree, encodeHandle, type TreeHandle } from './read.ts';
import { dataOf, isHandle, resolveRoot } from './handle.ts';

export type { TreeToken };

export const TREE: typeof TreeMember = Symbol('sittir.tree') as typeof TreeMember;

type Holder = { [TREE]?: TreeToken | null };

export interface NativeTree {
	readonly id: number;
	tokens: number;
	writtenSides?: true;
}

interface HeldToken extends TreeToken {
	native: NativeTree;
	readonly parsed?: TreeHandle;
	readonly copy?: number;
}

/** Mint the token of a tree this thread parsed. */
export function mintTreeToken(treeId: number, native: NativeTree = { id: treeId, tokens: 1 }): TreeToken {
	return { treeId, native } as TreeToken;
}

let copies = 0;

export function copyTreeToken(token: TreeToken): TreeToken {
	const { native, parsed = trees.get(token) } = token as HeldToken;
	native.tokens++;
	return { treeId: token.treeId, native, parsed, copy: ++copies } as TreeToken;
}

export const isCopyToken = (token: TreeToken): boolean => (token as HeldToken).copy !== undefined;

export const nativeTreeOf = (token: TreeToken): NativeTree => (token as HeldToken).native;

export function writableTreeOf(token: TreeToken, copied: (shared: NativeTree) => NativeTree): number {
	const held = token as HeldToken;
	const { native } = held;
	if (native.tokens > 1) {
		held.native = copied(native);
		native.tokens--;
	}
	held.native.writtenSides = true;
	return held.native.id;
}

export const holdsWrittenSides = (token: TreeToken): boolean => (token as HeldToken).native.writtenSides === true;

export function nativeHandleOf(token: TreeToken | undefined, handle: number): number {
	const id = (token as HeldToken | undefined)?.native?.id;
	return id === undefined || id === token!.treeId ? handle : encodeHandle(id, decodeIndex(handle));
}

export function nameInTree(coordinate: { readonly $treeHandle: number } | undefined, { treeId }: TreeToken): void {
	if (coordinate === undefined || decodeTree(coordinate.$treeHandle) === treeId) return;
	(coordinate as { $treeHandle: number }).$treeHandle = encodeHandle(treeId, decodeIndex(coordinate.$treeHandle));
}

export const nodeNameOf = (token: TreeToken | undefined, handle: number): string => {
	const copy = (token as HeldToken | undefined)?.copy;
	return copy === undefined ? `node:${handle}` : `node:${handle}:${copy}`;
};

/** Make `node` hold `token`, and with it the tree the token names. */
export function holdTreeOn(node: object, token: TreeToken): void {
	(node as Holder)[TREE] = token;
}

/** The token `node` holds, or `undefined` when it holds no tree. */
export function treeTokenOf(node: object): TreeToken | undefined {
	const own = (dataOf(node) as Holder)[TREE];
	if (own != null) return own;
	const tree = (node as { readonly $tree?: TreeHandle }).$tree;
	if (tree === undefined || !isHandle(node)) return undefined;
	if (tree.arena === undefined) return tree.token;
	resolveRoot(node);
	const at = (node as { readonly $at?: unknown }).$at;
	return typeof at === 'number' && tree.arena.parsed(at) ? tree.token : undefined;
}

/**
 * Make `to` hold the tree `from` holds, when it holds one, and return `to`.
 * For an object assembled member by member from a parsed one, which a spread
 * would have carried the token into.
 */
export function carryTree<T extends object>(from: object, to: T): T {
	const token = treeTokenOf(from);
	if (token !== undefined) holdTreeOn(to, token);
	return to;
}

const trees = new WeakMap<TreeToken, TreeHandle>();
export function registerTree(token: TreeToken, tree: TreeHandle): void {
	trees.set(token, tree);
}

export function treeOf(node: object): TreeHandle | undefined {
	const token = treeTokenOf(node);
	return token === undefined ? undefined : treeOfToken(token);
}

/** The tree `token` names, while it is registered. */
function treeOfToken(token: TreeToken): TreeHandle | undefined {
	const tree = trees.get(token);
	const { parsed } = token as HeldToken;
	if (tree !== undefined || parsed === undefined) return tree;
	const copy = parsed.copied!(token);
	trees.set(token, copy);
	return copy;
}

export function holdsTree(node: object): boolean {
	const token = treeTokenOf(node);
	return token !== undefined && namesTree(token);
}

const namesTree = (token: TreeToken): boolean => (token as HeldToken).parsed !== undefined || trees.has(token);

/** Make `node` stop holding its tree. */
export function releaseTreeOn(node: object): void {
	delete (node as Holder)[TREE];
}

/**
 * Refuse a coordinate that holds no tree. Its handle and span are numbers
 * into a tree table, and only the token says the tree they name is the one
 * the node was read from and is still live: without it a lookup would answer
 * from whatever tree has that id here.
 *
 * @throws When `node` holds no token.
 */
export function assertHoldsTree(node: object): void {
	if (treeTokenOf(node) !== undefined) return;
	throw new Error(
		'this node is a coordinate into a parsed tree but does not hold that tree: it is a copy that lost it (a structured clone, a JSON round trip, a copy across threads or processes) or was written by hand. Use the node the parse or read returned, parse the source here, or send the rendered text instead of the node'
	);
}
