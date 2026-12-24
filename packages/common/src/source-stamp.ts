import type { SourceMember } from '@sittir/types';
import { Source } from './source.ts';
import type { TreeHandle } from './read.ts';
import { isHandle, isParsedPosition } from './handle.ts';
import { isHeldParsed } from './node-data.ts';

export const SOURCE: typeof SourceMember = Symbol('sittir.source-stamp') as typeof SourceMember;

type Stamped = { [SOURCE]?: Source };

/**
 * Where a node came from: `Source.Ts` for a node read from a tree-sitter parse,
 * `Source.Factory` for one a builder made, a `$with` rebuild included. A spread
 * copy keeps its node's provenance.
 *
 * @param node - Any object.
 * @returns The node's provenance, or `undefined` when `node` is no node (a config,
 *   or a JSON, `structuredClone` or string-key copy of a node).
 */
export function sourceOf(node: object): Source | undefined {
	const own = (node as Stamped)[SOURCE];
	if (own !== undefined) return own;
	const tree = (node as { readonly $tree?: TreeHandle }).$tree;
	if (tree !== undefined && isHandle(node)) {
		if (isParsedPosition(node)) return Source.Ts;
		return tree.arena === undefined ? undefined : Source.Factory;
	}
	return isHeldParsed(node) ? Source.Ts : undefined;
}
