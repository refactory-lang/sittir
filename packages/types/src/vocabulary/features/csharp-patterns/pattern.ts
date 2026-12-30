import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export type Constant<G extends GrammarMap> = V.Expression.Any<G>;
	export namespace Expression {
		export namespace Call {
			export interface Construct<G extends GrammarMap, K extends Under<'pattern.expression.call.construct'> = 'pattern.expression.call.construct'> {
				readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Pattern.Any<G>>;
			}
		}
		export namespace Collection {
			export interface List<G extends GrammarMap, K extends Under<'pattern.expression.collection.list'> = 'pattern.expression.collection.list'> {
				readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Pattern.Any<G>>;
			}
		}
		export namespace Binary {
			export namespace Comparison {
				export interface Less<G extends GrammarMap, K extends Under<'pattern.expression.binary.comparison.less'> = 'pattern.expression.binary.comparison.less'> extends SubKindOf<V.Pattern<G, K>> {
					readonly $path: K;
					readonly right: Slot<G, K, 'right', V.Expression.Any<G>>;
				}
				export interface LessEqual<G extends GrammarMap, K extends Under<'pattern.expression.binary.comparison.less_equal'> = 'pattern.expression.binary.comparison.less_equal'> extends SubKindOf<V.Pattern<G, K>> {
					readonly $path: K;
					readonly right: Slot<G, K, 'right', V.Expression.Any<G>>;
				}
				export interface Greater<G extends GrammarMap, K extends Under<'pattern.expression.binary.comparison.greater'> = 'pattern.expression.binary.comparison.greater'> extends SubKindOf<V.Pattern<G, K>> {
					readonly $path: K;
					readonly right: Slot<G, K, 'right', V.Expression.Any<G>>;
				}
				export interface GreaterEqual<G extends GrammarMap, K extends Under<'pattern.expression.binary.comparison.greater_equal'> = 'pattern.expression.binary.comparison.greater_equal'> extends SubKindOf<V.Pattern<G, K>> {
					readonly $path: K;
					readonly right: Slot<G, K, 'right', V.Expression.Any<G>>;
				}
			}
			export namespace Logical {
				export interface And<G extends GrammarMap, K extends Under<'pattern.expression.binary.logical.and'> = 'pattern.expression.binary.logical.and'> extends SubKindOf<V.Pattern<G, K>> {
					readonly $path: K;
					readonly patterns: Slot<G, K, 'patterns', V.Pattern.Any<G>>[];
				}
			}
		}
		export namespace Unary {
			export interface Not<G extends GrammarMap, K extends Under<'pattern.expression.unary.not'> = 'pattern.expression.unary.not'> extends SubKindOf<V.Pattern<G, K>> {
				readonly $path: K;
				readonly argument: Slot<G, K, 'argument', V.Pattern.Any<G>>;
			}
		}
	}
}
