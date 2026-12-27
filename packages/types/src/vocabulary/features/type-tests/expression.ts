import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Binary {
		export namespace Membership {
			export interface Instanceof<G extends GrammarMap, K extends Under<'expression.binary.membership.instanceof'> = 'expression.binary.membership.instanceof'> extends SubKindOf<V.Expression.Binary<G, K>, 'operator' | 'right'> {
				readonly $path: K;
				readonly operator?: never;
				readonly right?: Slot<G, K, 'right', V.Expression.AnyWithPattern<G>>;
			}
		}
	}
}
