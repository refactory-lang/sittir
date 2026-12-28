import type { NodeMap } from '../../../compiler/types.ts';
import type { KindEnumEntry } from '../../../compiler/model/kind-discriminant.ts';

/** An entry for each kind of a fixture's node map, by the id the fixture stamped, or a number of its own. */
export const entriesOf = (nodeMap: NodeMap): readonly KindEnumEntry[] =>
	[...nodeMap.nodes].map(([kind, node], index) => ({ kind, id: node.kindId ?? 10_000 + index }) as KindEnumEntry);
