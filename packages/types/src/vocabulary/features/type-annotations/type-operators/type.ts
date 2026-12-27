import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Unary<G extends GrammarMap, K extends Under<'type.expression.unary'> = 'type.expression.unary'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
	}
}
