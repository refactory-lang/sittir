import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Resource<G extends GrammarMap, K extends Under<'statement.resource'> = 'statement.resource'> {
		readonly finalizer?: Slot<G, K, 'finalizer', V.Statement.Any<G>>[];
		readonly handlers?: Slot<G, K, 'handlers', V.Clause.Any<G>>[];
	}
}
