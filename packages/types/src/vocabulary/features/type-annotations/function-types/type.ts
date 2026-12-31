import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Function<G extends GrammarMap, K extends Under<'type.expression.function'> = 'type.expression.function'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by rt
			readonly $path: K;
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.AnyWithType<G> | string>[];
			readonly returnType?: Slot<G, K, 'returnType', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly trait?: Slot<G, K, 'trait', V.Identifier.Simple<G> | V.Identifier.Qualified<G> | V.Identifier.Any<G>>;
			// r only
		}
	}
}
