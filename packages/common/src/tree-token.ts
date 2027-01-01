import type { TreeMember, TreeToken } from '@semmetree/types';
import type { TreeHandle } from './read.ts';
import { dataOf, isHandle, isObjectNode, isRecordPosition, readOfLink, resolveRoot, type ObjectLink } from './handle.ts';

export type { TreeToken };

export const TREE: typeof TreeMember = Symbol('semmetree.tree') as typeof TreeMember;

type Holder = { [TREE]?: TreeToken | null };

interface HeldToken extends TreeToken {
	readonly from?: TreeToken;
	readonly copy?: number;
}

/** Mint the token of a tree this thread parsed. */
export function mintTreeToken(treeId: number): TreeToken {
	return { treeId } as TreeToken;
}

let copies = 0;

export function copyTreeToken(token: TreeToken): TreeToken {
	const { from = token } = token as HeldToken;
	return { treeId: token.treeId, from, copy: ++copies } as TreeToken;
}

export const isCopyToken = (token: TreeToken): boolean => (token as HeldToken).copy !== undefined;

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
	return isRecordPosition(node) && readOfLink(node.$link) !== undefined ? tree.token : undefined;
}

export function treeStandsAsRead(node: object, link: ObjectLink | null | undefined = isObjectNode(node) ? node.$link : undefined): boolean {
	const token = (dataOf(node) as Holder)[TREE];
	return (token == null || !isCopyToken(token)) && (link == null || link.root.read);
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
	const { from } = token as HeldToken;
	if (tree !== undefined || from === undefined) return tree;
	const copy = trees.get(from)?.copied!(token);
	if (copy !== undefined) trees.set(token, copy);
	return copy;
}

export function parsedTreeOf(node: object): TreeHandle | undefined {
	const token = treeTokenOf(node) as HeldToken | undefined;
	return token === undefined ? undefined : trees.get(token.from ?? token);
}

export function holdsTree(node: object): boolean {
	const token = treeTokenOf(node);
	return token !== undefined && namesTree(token);
}

const namesTree = (token: TreeToken): boolean => trees.has((token as HeldToken).from ?? token);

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
