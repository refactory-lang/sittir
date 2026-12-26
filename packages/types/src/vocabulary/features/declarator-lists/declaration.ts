import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Declaration {
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly declarators?: Slot<
			G,
			K,
			'declarators',
			| V.Declaration.Variable<G>
			| V.Declaration.Variable.Pattern<G>
			| V.Declaration.Variable.Constant<G>
			| V.Declaration.Variable.Reassignable<G>
			| gate.In<G, features.GoDeclarations, V.Declaration.Variable.Private<G> | V.Declaration.Variable.Public<G>>
		>[];
	}
}
