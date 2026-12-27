import type { GrammarMap } from '../../map.ts';
import type { Modifier } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Method<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.PrivateName<G>>;
		}
	}
}
