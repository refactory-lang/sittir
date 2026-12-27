import type { GrammarMap } from '../../../map.ts';
import type { Modifier } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap> {
				readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			}
			export interface Setter<G extends GrammarMap> {
				readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			}
		}
		export interface Constructor<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export interface Property<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
	export interface Parameter<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Parameter {
		export interface Constant<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Receiver<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Variadic<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
	}
}
