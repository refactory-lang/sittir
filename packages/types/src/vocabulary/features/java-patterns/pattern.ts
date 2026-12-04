import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Declaration {
		export namespace Variable {
			export interface Constant<G extends GrammarMap, K extends Under<'pattern.declaration.variable.constant'> = 'pattern.declaration.variable.constant'> extends SubKindOf<V.Pattern.Declaration.Variable<G, K>> {
				readonly $path: K;
			}
		}
	}
}
