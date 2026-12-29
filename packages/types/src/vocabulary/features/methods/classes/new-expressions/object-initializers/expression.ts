import type { GrammarMap, Slot } from '../../../../../map.ts';
import type { Under } from '../../../../../utils.ts';
import type * as V from '../../../../../index.ts';
export namespace Expression {
	export namespace Call {
		export interface Construct<G extends GrammarMap, K extends Under<'expression.call.construct'> = 'expression.call.construct'> {
			readonly initializers?: Slot<G, K, 'initializers', V.Expression.Any<G>>[];
		}
	}
}
