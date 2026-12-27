import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export interface Call<G extends GrammarMap, K extends Under<'expression.call'> = 'expression.call'> {
		readonly typeArguments?: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G>>[];
		// rt only
	}
	export namespace Call {
		export interface Member<G extends GrammarMap, K extends Under<'expression.call.member'> = 'expression.call.member'> {
			readonly typeArguments?: Slot<G, K, 'typeArguments', V.Type.AnyWithTypeArgument<G>>[];
			// rt only
		}
	}
}
