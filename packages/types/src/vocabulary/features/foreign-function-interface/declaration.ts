import type { GrammarMap } from '../../map.ts';
import type { Modifier } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Method<G extends GrammarMap> {
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export namespace Method {
			export interface Class<G extends GrammarMap> {
				readonly extern?: never;
			}
			export namespace Signature {
				export interface Abstract<G extends GrammarMap> {
					readonly extern?: never;
				}
			}
			export interface Special<G extends GrammarMap> {
				readonly extern?: never;
			}
		}
	}
}
