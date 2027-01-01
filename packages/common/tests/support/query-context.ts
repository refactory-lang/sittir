import type { SlotTable } from '@semmetree/model/slot-rows';
import type { QueryPlan, SlotModifierRefusal, SlotModifierTest } from '@semmetree/types';
import { queryFacet, type DescendantWalk, type QueryHooks } from '../../src/query.ts';
import { holdTreeOn, mintTreeToken, registerTree } from '../../src/tree-token.ts';
import { languageSlotsOf } from './language-slots.ts';
import { holdsKinds } from '../../src/language.ts';

export const IDENTITY: QueryHooks['membership'] = { isMember: (kind, type) => kind === type, membersOf: (kind) => [kind] };

export interface DeclaredModifiers {
	readonly kinds?: Readonly<Record<number, Readonly<Record<string, QueryPlan | null>>>>;
	readonly slots?: Readonly<Record<number, Readonly<Record<string, Readonly<Record<string, SlotModifierTest | SlotModifierRefusal>>>>>>;
}

const modifierHooks = ({ kinds = {}, slots = {} }: DeclaredModifiers): Pick<QueryHooks, 'queryModifiers' | 'querySlotModifiers'> => ({
	queryModifiers: {
		planOf: (kind, modifier) => kinds[kind]?.[modifier],
		isDeclared: (modifier) => Object.values(kinds).some((declared) => modifier in declared)
	},
	querySlotModifiers: {
		testOf: (kind, slot, modifier) => slots[kind]?.[slot]?.[modifier],
		isDeclared: (slot, modifier) => Object.values(slots).some((held) => modifier in (held[slot] ?? {}))
	}
});

/** The descendants view of a node on an empty synthetic tree that records each walk, with kinds named `kind_<id>`; a walk of it ends after `calls` calls. */
export function queryContext<View>(rows: SlotTable, membership = IDENTITY, modifiers: DeclaredModifiers = {}, calls = 1) {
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
		slots: languageSlotsOf(rows),
		querySlotPaths: () => undefined,
		querySlotKinds: () => [],
		visitStored: () => true,
		visitPlaces: () => true,
		...modifierHooks(modifiers),
		membership,
		kindTest: holdsKinds,
		queryPaths: undefined,
		kindName: (kind) => `kind_${kind}`,
		viewRead: (data) => data,
		view: (data) => data
	};
	const facet = queryFacet(node, hooks) as { readonly $descendants: View };
	return { view: facet.$descendants, walks };
}
