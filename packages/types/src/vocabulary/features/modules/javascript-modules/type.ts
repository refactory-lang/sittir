import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Type {
	export namespace Expression {
		export namespace Call {
			export interface Import<G extends GrammarMap, K extends Under<'type.expression.call.import'> = 'type.expression.call.import'> extends SubKindOf<V.Type.Expression<G, K>>, Fields.HasModule {
				// claimed by t
				readonly $path: K;
				readonly module: Slot<G, K, 'module', V.Expression.Any<G>>;
				readonly attributes?: Slot<G, K, 'attributes', V.Clause.Import.Attributes.Any<G>>;
				readonly qualifier?: Slot<G, K, 'qualifier', V.Identifier.Any<G>>;
				readonly typeArguments?: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G>>[];
			}
		}
	}
}
