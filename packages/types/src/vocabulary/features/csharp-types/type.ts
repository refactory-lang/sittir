import type { GrammarMap, Slot, Text } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Element {
		export interface Dimension<G extends GrammarMap, K extends Under<'type.element.dimension'> = 'type.element.dimension'> {
			readonly lengths?: Slot<G, K, 'lengths', V.Expression.Any<G> | null>[];
		}
	}
	export namespace Expression {
		export namespace Collection {
			export interface List<G extends GrammarMap, K extends Under<'type.expression.collection.list'> = 'type.expression.collection.list'> {
				readonly lengths?: Slot<G, K, 'lengths', V.Expression.Any<G> | null>[];
				readonly dimensions?: Slot<G, K, 'dimensions', V.Type.Element.Dimension<G>>[];
			}
		}
		export namespace Function {
			export interface Pointer<G extends GrammarMap, K extends Under<'type.expression.function.pointer'> = 'type.expression.function.pointer'> {
				readonly callingConvention?: Slot<G, K, 'callingConvention', V.Identifier.Any<G> | string>;
			}
		}
		export interface Reference<G extends GrammarMap, K extends Under<'type.expression.reference'> = 'type.expression.reference'> {
			readonly readonly?: Modifier;
		}
	}
	export namespace Primitive {
		export type Decimal<G extends GrammarMap> = Text<G, 'type.primitive.decimal'>;
	}
	export interface Scoped<G extends GrammarMap, K extends Under<'type.scoped'> = 'type.scoped'> extends SubKindOf<V.Type<G, K>> {
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
	}
}
