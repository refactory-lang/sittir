import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Variable {
		export interface Reassignable<G extends GrammarMap, K extends Under<'declaration.variable.reassignable'> = 'declaration.variable.reassignable'> extends SubKindOf<V.Declaration.Variable<G, K>, 'declarators'> {
			// claimed by t
			readonly $path: K;
			readonly declarators: Slot<
				G,
				K,
				'declarators',
				| V.Declaration.Variable<G>
				| V.Declaration.Variable.Pattern<G>
				| V.Declaration.Variable.Constant<G>
				| V.Declaration.Variable.Reassignable<G>
			>[];
		}
	}
}
