import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Break<G extends GrammarMap, K extends Under<'statement.break'> = 'statement.break'> {
		readonly expression?: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
}
