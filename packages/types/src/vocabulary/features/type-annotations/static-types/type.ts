import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Collection {
			export interface List<G extends GrammarMap, K extends Under<'type.expression.collection.list'> = 'type.expression.collection.list'> extends SubKindOf<V.Type.Expression<G, K>> {
				// claimed by rt
				readonly $path: K;
				readonly element?: Slot<G, K, 'element', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
			export interface Tuple<G extends GrammarMap, K extends Under<'type.expression.collection.tuple'> = 'type.expression.collection.tuple'> extends SubKindOf<V.Type.Expression<G, K>> {
				// claimed by rt
				readonly $path: K;
				readonly elements?: Slot<G, K, 'elements', V.Element.Tuple.Member.Any<G> | V.Identifier.Any<G> | V.Type.Any<G>>[];
			}
		}
		export interface Function<G extends GrammarMap, K extends Under<'type.expression.function'> = 'type.expression.function'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by rt
			readonly $path: K;
			readonly extern?: Slot<G, K, 'extern', V.Modifier.Extern<G>>;
			// r only
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.AnyWithType<G> | string>[];
			readonly returnType?: Slot<G, K, 'returnType', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly trait?: Slot<G, K, 'trait', V.Identifier<G> | V.Identifier.Qualified<G> | V.Identifier.Any<G>>;
			// r only
		}
		export interface Parenthesized<G extends GrammarMap, K extends Under<'type.expression.parenthesized'> = 'type.expression.parenthesized'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by rt
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
	}
	// claimed by rt
	export type Primitive<G extends GrammarMap> = Text<G, 'type.primitive'>;
	export namespace Primitive {
		// claimed by rt
		export type Boolean<G extends GrammarMap> = Text<G, 'type.primitive.boolean'>;
		export type Floating<G extends GrammarMap> = Text<G, 'type.primitive.floating'>;
		export namespace Floating {
			// claimed by rt
			export type Float64<G extends GrammarMap> = Text<G, 'type.primitive.floating.float64'>;
		}
		// claimed by rt
		export type Never<G extends GrammarMap> = Text<G, 'type.primitive.never'>;
		// claimed by rt
		export type String<G extends GrammarMap> = Text<G, 'type.primitive.string'>;
	}
}
