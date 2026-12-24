import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export namespace Case {
		export interface Switch<G extends GrammarMap, K extends Under<'clause.case.switch'> = 'clause.case.switch'> extends SubKindOf<V.Clause.Case<G, K>> {
			readonly $path: K;
			readonly labels: Slot<G, K, 'labels', V.Clause.Case.Label.Default<G> | V.Expression.AnyWithType<G> | V.Expression.AnyWithPattern<G>>[];
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
		export namespace Label {
			export interface Default<G extends GrammarMap, K extends Under<'clause.case.label.default'> = 'clause.case.label.default'> extends SubKindOf<V.Clause.Case<G, K>> {
				readonly $path: K;
			}
		}
	}
}
