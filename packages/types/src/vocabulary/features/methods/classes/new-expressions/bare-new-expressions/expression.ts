import type { GrammarMap } from '../../../../../map.ts';
import type { SubKindOf, Under } from '../../../../../utils.ts';
import type * as V from '../../../../../index.ts';
export namespace Expression {
	export namespace Call {
		export namespace Construct {
			export interface Bare<G extends GrammarMap, K extends Under<'expression.call.construct.bare'> = 'expression.call.construct.bare'> extends SubKindOf<V.Expression.Call.Construct<G, K>, 'arguments'> {
				// claimed by t
				readonly $path: K;
				readonly arguments?: never;
			}
		}
	}
}
