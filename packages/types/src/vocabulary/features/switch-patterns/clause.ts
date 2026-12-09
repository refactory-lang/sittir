import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export namespace Case {
		export interface Switch<G extends GrammarMap, K extends Under<'clause.case.switch'> = 'clause.case.switch'> {
			readonly guard?: Slot<G, K, 'guard', V.Expression.Any<G>>;
		}
	}
}
