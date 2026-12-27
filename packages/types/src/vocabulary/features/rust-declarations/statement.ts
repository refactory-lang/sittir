import type { GrammarMap } from '../../map.ts';
import type { Modifier } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export type Attribute<G extends GrammarMap> = V.Attribute<G>;
	export interface Import<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Import {
		export interface From<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Future<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Module<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
	}
}
