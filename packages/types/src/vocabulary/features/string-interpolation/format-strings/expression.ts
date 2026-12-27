import type { GrammarMap, Slot } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export interface Interpolation<G extends GrammarMap, K extends Under<'expression.interpolation'> = 'expression.interpolation'> {
		readonly conversion?: Slot<G, K, 'conversion', V.Expression.Interpolation.Conversion<G>>;
		readonly debug?: Modifier;
		readonly formatSpec?: Slot<G, K, 'formatSpec', V.Expression.Interpolation.Format<G>>;
	}
	export namespace Interpolation {
		export interface Conversion<G extends GrammarMap, K extends Under<'expression.interpolation.conversion'> = 'expression.interpolation.conversion'> extends SubKindOf<V.Expression.Interpolation<G, K>> {
			// claimed by p
			readonly $path: K;
			readonly $value: string;
		}
		export interface Format<G extends GrammarMap, K extends Under<'expression.interpolation.format'> = 'expression.interpolation.format'> extends SubKindOf<V.Expression.Interpolation<G, K>> {
			// claimed by p
			readonly $path: K;
			readonly elements?: Slot<G, K, 'elements', V.Expression.Interpolation<G> | string>[];
		}
	}
}
