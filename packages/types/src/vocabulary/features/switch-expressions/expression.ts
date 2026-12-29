import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Expression {
	export interface Switch<G extends GrammarMap, K extends Under<'expression.switch'> = 'expression.switch'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly cases: Slot<G, K, 'cases', V.Clause.Case.Switch.Any<G> | gate.In<G, features.PatternCases, V.Clause.Case.Match<G>>>[];
		readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
	}
}
