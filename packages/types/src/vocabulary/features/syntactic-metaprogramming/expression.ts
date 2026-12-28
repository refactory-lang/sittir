import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Call {
		export interface Macro<G extends GrammarMap, K extends Under<'expression.call.macro'> = 'expression.call.macro'> extends SubKindOf<V.Expression.Call<G, K>, 'arguments' | 'callee'> {
			// claimed by r
			readonly $path: K;
			readonly arguments:
				Slot<
				G,
				K,
				'arguments',
				| V.Macro.Group.Brace<G>
				| V.Macro.Group.Bracket<G>
				| V.Macro.Group.Paren<G>
			>;
			readonly callee: Slot<G, K, 'callee', V.Identifier.Any<G>>;
			readonly terminated?: Modifier;
		}
	}
}
