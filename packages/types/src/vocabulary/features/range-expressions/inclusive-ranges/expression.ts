import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export namespace Range {
		export interface Inclusive<G extends GrammarMap, K extends Under<'expression.range.inclusive'> = 'expression.range.inclusive'> extends SubKindOf<V.Expression.Range<G, K>> {
			readonly $path: K;
		}
		export namespace Inclusive {
			export interface Legacy<G extends GrammarMap, K extends Under<'expression.range.inclusive.legacy'> = 'expression.range.inclusive.legacy'> extends SubKindOf<V.Expression.Range.Inclusive<G, K>> {
				readonly $path: K;
			}
		}
	}
}
