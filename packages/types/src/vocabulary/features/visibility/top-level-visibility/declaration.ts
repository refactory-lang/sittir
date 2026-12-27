import type { GrammarMap } from '../../../map.ts';
import type { Modifier } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Type {
		export interface Struct<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export interface TypeAlias<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export namespace TypeAlias {
			export interface Associated<G extends GrammarMap> {
				readonly accessLevel?: never;
			}
		}
	}
	export interface Variable<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Variable {
		export interface Constant<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Pattern<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Reassignable<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
	}
}
