import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> {
			readonly returnType?: Slot<
				G,
				K,
				'returnType',
				| V.Identifier.Any<G>
				| V.Literal.Any<G>
				| V.Type.AnyWithExpression<G>
			>;
			// p only
		}
	}
}
