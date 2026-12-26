import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as gate from '../../../utils.ts';
import type * as features from '../../index.ts';
export namespace Declaration {
	export interface Constant<G extends GrammarMap, K extends Under<'declaration.constant'> = 'declaration.constant'> {
		readonly declarators?: Slot<
			G,
			K,
			'declarators',
			V.Declaration.Variable<G> | gate.In<G, features.GoDeclarations, V.Declaration.Constant<G> | V.Declaration.Constant.Private<G> | V.Declaration.Constant.Public<G>>
		>[];
	}
}
