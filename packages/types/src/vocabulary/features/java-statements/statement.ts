import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export namespace Break {
		export interface Yield<G extends GrammarMap, K extends Under<'statement.break.yield'> = 'statement.break.yield'> extends SubKindOf<V.Statement.Break<G, K>, 'expression' | 'label'> {
			readonly $path: K;
			readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
			readonly label?: never;
		}
	}
	export interface Resource<G extends GrammarMap, K extends Under<'statement.resource'> = 'statement.resource'> {
		readonly finalizer?: Slot<G, K, 'finalizer', V.Statement.Any<G>>[];
		readonly handlers?: Slot<G, K, 'handlers', V.Clause.Any<G>>[];
	}
}
