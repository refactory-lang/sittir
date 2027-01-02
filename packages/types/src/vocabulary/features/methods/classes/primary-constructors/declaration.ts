import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G>>[];
			readonly parameters?: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
		}
		export interface Struct<G extends GrammarMap, K extends Under<'declaration.type.struct'> = 'declaration.type.struct'> {
			readonly parameters?: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
		}
	}
}
