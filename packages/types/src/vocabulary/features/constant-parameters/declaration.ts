import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Parameter {
		export interface Constant<G extends GrammarMap, K extends Under<'declaration.parameter.constant'> = 'declaration.parameter.constant'> extends SubKindOf<V.Declaration.Parameter<G, K>> {
			readonly $path: K;
		}
	}
}
