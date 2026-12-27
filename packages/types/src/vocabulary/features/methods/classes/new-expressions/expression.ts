import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Expression {
	export namespace Call {
		export interface Construct<G extends GrammarMap, K extends Under<'expression.call.construct'> = 'expression.call.construct'> extends SubKindOf<V.Expression.Call<G, K>, 'arguments' | 'callee'> {
			// claimed by t
			readonly $path: K;
			readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G>>[];
			readonly callee: Slot<G, K, 'callee', V.Expression.AnyWithType<G>>;
		}
	}
}
