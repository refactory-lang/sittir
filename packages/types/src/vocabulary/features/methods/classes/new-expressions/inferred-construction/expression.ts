import type { GrammarMap } from '../../../../../map.ts';
import type { SubKindOf, Under } from '../../../../../utils.ts';
import type * as V from '../../../../../index.ts';
export namespace Expression {
	export namespace Call {
		export namespace Construct {
			export interface Inferred<G extends GrammarMap, K extends Under<'expression.call.construct.inferred'> = 'expression.call.construct.inferred'> extends SubKindOf<V.Expression.Call.Construct<G, K>, 'callee'> {
				readonly $path: K;
				readonly callee?: never;
			}
		}
	}
}
