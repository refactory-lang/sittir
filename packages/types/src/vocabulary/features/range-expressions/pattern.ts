import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export interface Range<G extends GrammarMap, K extends Under<'pattern.expression.range'> = 'pattern.expression.range'> extends SubKindOf<V.Pattern<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly end?: Slot<G, K, 'end', V.Identifier.Any<G> | V.Literal.Any<G> | string>;
			readonly start?: Slot<G, K, 'start', V.Identifier.Any<G> | V.Literal.Any<G> | string>;
		}
		export namespace Range {
			export interface Exclusive<G extends GrammarMap, K extends Under<'pattern.expression.range.exclusive'> = 'pattern.expression.range.exclusive'> extends SubKindOf<V.Pattern.Expression.Range<G, K>> {
				// claimed by r
				readonly $path: K;
			}
			export interface Inclusive<G extends GrammarMap, K extends Under<'pattern.expression.range.inclusive'> = 'pattern.expression.range.inclusive'> extends SubKindOf<V.Pattern.Expression.Range<G, K>> {
				// claimed by r
				readonly $path: K;
			}
			export namespace Inclusive {
				export interface Legacy<G extends GrammarMap, K extends Under<'pattern.expression.range.inclusive.legacy'> = 'pattern.expression.range.inclusive.legacy'> extends SubKindOf<V.Pattern.Expression.Range.Inclusive<G, K>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
	}
}
