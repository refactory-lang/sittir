import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Function {
			export interface Pointer<G extends GrammarMap, K extends Under<'type.expression.function.pointer'> = 'type.expression.function.pointer'> extends SubKindOf<V.Type.Expression<G, K>> {
				readonly $path: K;
				readonly parameters?: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
				readonly returnType: Slot<G, K, 'returnType', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
			}
		}
	}
}
