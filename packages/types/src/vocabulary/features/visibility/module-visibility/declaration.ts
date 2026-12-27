import type { GrammarMap } from '../../../map.ts';
import type { Modifier } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Constant<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export interface Function<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Import {
		export interface Package<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
	export namespace Member {
		export interface EnumMember<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
	export interface Module<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Module {
		export interface External<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Foreign<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Global<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
	}
	export namespace Type {
		export interface Definition<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export interface Enum<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export namespace Interface {
			export interface Trait<G extends GrammarMap> {
				readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			}
		}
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
		export interface Union<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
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
