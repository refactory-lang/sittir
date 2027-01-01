import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export namespace Call {
		export interface Import<G extends GrammarMap, K extends Under<'expression.call.import'> = 'expression.call.import'> extends SubKindOf<V.Expression.Call<G, K>, 'callee'> {
			// claimed by t
			readonly $path: K;
			readonly callee?: never;
		}
	}
}
