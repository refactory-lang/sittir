import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Function<G extends GrammarMap, K extends Under<'type.expression.function'> = 'type.expression.function'> {
			readonly typeParameters?: Slot<
				G,
				K,
				'typeParameters',
				V.Declaration.TypeParameter<G> | V.Declaration.TypeParameter.Lifetime<G> | V.Declaration.TypeParameter.Value<G>
			>[];
		}
		export namespace Function {
			export interface Constructor<G extends GrammarMap, K extends Under<'type.expression.function.constructor'> = 'type.expression.function.constructor'> {
				readonly typeParameters?: Slot<G, K, 'typeParameters', V.Declaration.TypeParameter<G>>[];
			}
		}
	}
}
