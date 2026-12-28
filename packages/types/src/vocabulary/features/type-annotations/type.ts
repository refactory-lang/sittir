import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Instantiation<G extends GrammarMap, K extends Under<'type.expression.instantiation'> = 'type.expression.instantiation'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by prt
			readonly $path: K;
			readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | string | V.Identifier.Qualified<G>>;
			readonly typeArguments?: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G> | gate.In<G, features.CsharpTypes, null>>[];
		}
	}
}
