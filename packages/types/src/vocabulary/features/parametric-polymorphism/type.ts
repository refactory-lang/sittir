import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export interface Abstract<G extends GrammarMap, K extends Under<'type.abstract'> = 'type.abstract'> {
	}
	export interface Function<G extends GrammarMap, K extends Under<'type.function'> = 'type.function'> {
		readonly typeParameters?: Slot<G, K, 'typeParameters', V.Declaration.TypeParameter<G> | V.Identifier.Lifetime<G>>[];
	}
	export namespace Function {
		export interface Constructor<G extends GrammarMap, K extends Under<'type.function.constructor'> = 'type.function.constructor'> {
		}
	}
}
