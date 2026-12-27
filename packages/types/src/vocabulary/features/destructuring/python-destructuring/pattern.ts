import type { GrammarMap, Slot } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Pattern {
	export namespace Element {
		export namespace Spread {
			export interface Map<G extends GrammarMap, K extends Under<'pattern.element.spread.map'> = 'pattern.element.spread.map'> extends SubKindOf<V.Pattern.Element.Spread<G, K>> {
				// claimed by p
				readonly $path: K;
			}
		}
	}
	export namespace Expression {
		export namespace Binary {
			export interface Arithmetic<G extends GrammarMap, K extends Under<'pattern.expression.binary.arithmetic'> = 'pattern.expression.binary.arithmetic'> extends SubKindOf<V.Pattern<G, K>> {
				// claimed by p
				readonly $path: K;
				readonly left:
					Slot<
					G,
					K,
					'left',
					| V.Literal.Number.Float.Any<G>
					| V.Literal.Number.Integer<G>
					| V.Literal.Number.Integer.Big<G>
					| V.Literal.Number.Integer.Big.Binary<G>
					| V.Literal.Number.Integer.Big.Hex<G>
					| V.Literal.Number.Integer.Big.Octal<G>
					| V.Literal.Number.Integer.Binary<G>
					| V.Literal.Number.Integer.Hex<G>
					| V.Literal.Number.Integer.Imaginary<G>
					| V.Literal.Number.Integer.Octal<G>
				>;
				readonly right:
					Slot<
					G,
					K,
					'right',
					| V.Literal.Number.Float.Any<G>
					| V.Literal.Number.Integer<G>
					| V.Literal.Number.Integer.Big<G>
					| V.Literal.Number.Integer.Big.Binary<G>
					| V.Literal.Number.Integer.Big.Hex<G>
					| V.Literal.Number.Integer.Big.Octal<G>
					| V.Literal.Number.Integer.Binary<G>
					| V.Literal.Number.Integer.Hex<G>
					| V.Literal.Number.Integer.Imaginary<G>
					| V.Literal.Number.Integer.Octal<G>
				>;
				readonly negative?: Modifier;
			}
			export namespace Arithmetic {
				export interface Add<G extends GrammarMap, K extends Under<'pattern.expression.binary.arithmetic.add'> = 'pattern.expression.binary.arithmetic.add'> extends SubKindOf<V.Pattern.Expression.Binary.Arithmetic<G, K>> {
					// claimed by p
					readonly $path: K;
				}
				export interface Subtract<G extends GrammarMap, K extends Under<'pattern.expression.binary.arithmetic.subtract'> = 'pattern.expression.binary.arithmetic.subtract'> extends SubKindOf<V.Pattern.Expression.Binary.Arithmetic<G, K>> {
					// claimed by p
					readonly $path: K;
				}
			}
		}
		export namespace Collection {
			export namespace Tuple {
				export interface Bare<G extends GrammarMap, K extends Under<'pattern.expression.collection.tuple.bare'> = 'pattern.expression.collection.tuple.bare'> extends SubKindOf<V.Pattern.Expression.Collection.Tuple<G, K>> {
					// claimed by p
					readonly $path: K;
					readonly trailingComma?: Modifier;
				}
			}
		}
	}
}
