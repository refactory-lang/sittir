import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export interface Lambda<G extends GrammarMap, K extends Under<'expression.lambda'> = 'expression.lambda'> {
		readonly move?: Modifier;
		// r only
	}
	export interface Reference<G extends GrammarMap, K extends Under<'expression.reference'> = 'expression.reference'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly argument: Slot<G, K, 'argument', V.Expression.Any<G>>;
		readonly exclusive?: Modifier;
		readonly raw?: Modifier;
		readonly writable?: Modifier;
	}
	export namespace Unary {
		export interface Deref<G extends GrammarMap, K extends Under<'expression.unary.deref'> = 'expression.unary.deref'> extends SubKindOf<V.Expression.Unary<G, K>> {
			readonly $path: K;
		}
	}
}
