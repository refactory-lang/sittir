import type { QuerySlots } from '@sittir/types';
import { queryFacet, type DescendantWalk, type QueryHooks } from '../../src/query.ts';
import { holdTreeOn, mintTreeToken, registerTree } from '../../src/tree-token.ts';
import { holdsKinds } from '../../src/language.ts';

export const IDENTITY: QueryHooks['membership'] = { isMember: (kind, type) => kind === type, membersOf: (kind) => [kind] };

type ModifierTables = Pick<QueryHooks, 'queryModifiers' | 'querySlotModifiers'>;

/** The descendants view of a node on an empty synthetic tree that records each walk, with kinds named `kind_<id>`; a walk of it ends after `calls` calls. */
export function queryContext<View>(querySlots: QuerySlots, membership = IDENTITY, flags: ModifierTables = { queryModifiers: {}, querySlotModifiers: {} }, calls = 1) {
	const walks: DescendantWalk[] = [];
	const node = { $type: 0, $_layout: { at: { $treeHandle: 1, $span: { start: 0, end: 0 }, $type: 0 } } } as const;
	const token = mintTreeToken(1);
	registerTree(token, {
		query: {
			descendants(walk) {
				walks.push(walk);
				return { items: [], resume: walks.length < calls ? [0] : null, origin: { handle: 0 }, prefixes: [], routes: [] };
			},
			planHolds: () => []
		}
	});
	holdTreeOn(node, token);
	const hooks: QueryHooks = {
		querySlots,
		...flags,
		membership,
		kindTest: holdsKinds,
		portable: undefined,
		kindName: (kind) => `kind_${kind}`,
		wrap: (data) => data,
		view: (data) => data
	};
	const facet = queryFacet(node, hooks) as { readonly $descendants: View };
	return { view: facet.$descendants, walks };
}
