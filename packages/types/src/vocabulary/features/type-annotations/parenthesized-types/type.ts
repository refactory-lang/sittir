import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Parenthesized<G extends GrammarMap, K extends Under<'type.expression.parenthesized'> = 'type.expression.parenthesized'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by rt
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
	}
}
