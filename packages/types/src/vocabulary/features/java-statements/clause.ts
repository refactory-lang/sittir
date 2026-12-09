import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export namespace Case {
		export namespace Switch {
			export interface Rule<G extends GrammarMap, K extends Under<'clause.case.switch.rule'> = 'clause.case.switch.rule'> extends SubKindOf<V.Clause.Case.Switch<G, K>> {
				readonly $path: K;
				readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
			}
		}
	}
}
