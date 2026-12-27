import type { GrammarMap } from '../../../map.ts';
import type { Modifier } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap> {
				readonly accessLevel?: Modifier<V.AccessLevel.PrivateName<G>>;
			}
			export interface Setter<G extends GrammarMap> {
				readonly accessLevel?: Modifier<V.AccessLevel.PrivateName<G>>;
			}
		}
		export interface Field<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.PrivateName<G>>;
		}
		export interface Property<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.PrivateName<G>>;
		}
	}
}
