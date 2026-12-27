import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap, K extends Under<'declaration.parameter.receiver'> = 'declaration.parameter.receiver'> extends SubKindOf<V.Declaration.Parameter<G, K>, 'mutable' | 'name'> {
			// claimed by rt
			readonly $path: K;
			readonly name?: never;
		}
	}
}
