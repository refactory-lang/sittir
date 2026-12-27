import type { GrammarMap } from '../../map.ts';
import type { Modifier } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Function<G extends GrammarMap> {
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export namespace Function {
			export interface Constructor<G extends GrammarMap> {
				readonly extern?: never;
			}
		}
	}
}
