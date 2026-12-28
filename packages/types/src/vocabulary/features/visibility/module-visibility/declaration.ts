import type { GrammarMap } from '../../../map.ts';
import type { Modifier } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Constant<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Type {
		export interface Enum<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
}
