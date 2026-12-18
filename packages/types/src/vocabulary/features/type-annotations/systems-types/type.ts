import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { Modified, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export interface Abstract<G extends GrammarMap, K extends Under<'type.abstract'> = 'type.abstract'> extends SubKindOf<V.Type<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly bounds: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
	}
	export interface Dynamic<G extends GrammarMap, K extends Under<'type.dynamic'> = 'type.dynamic'> extends SubKindOf<V.Type<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly bounds: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
	}
	export namespace Expression {
		export namespace Collection {
			export namespace List {
				export interface Repeat<G extends GrammarMap, K extends Under<'type.expression.collection.list.repeat'> = 'type.expression.collection.list.repeat'> extends SubKindOf<V.Type.Expression.Collection.List<G, K>> {
					// claimed by r
					readonly $path: K;
					readonly length: Slot<G, K, 'length', V.Expression.Any<G>>;
				}
			}
		}
		export namespace Instantiation {
			export interface Turbofish<G extends GrammarMap, K extends Under<'type.expression.instantiation.turbofish'> = 'type.expression.instantiation.turbofish'> extends SubKindOf<V.Type.Expression.Instantiation<G, K>, 'type' | 'typeArguments'> {
				// claimed by r
				readonly $path: K;
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G>>;
				readonly typeArguments: Slot<G, K, 'typeArguments', V.Element.TypeArgument<G>>[];
			}
		}
		export interface Reference<G extends GrammarMap, K extends Under<'type.expression.reference'> = 'type.expression.reference'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export namespace Reference {
			export interface Raw<G extends GrammarMap, K extends Under<'type.expression.reference.raw'> = 'type.expression.reference.raw'> extends SubKindOf<V.Type.Expression.Reference<G, K>, 'exclusive' | 'lifetime'> {
				// claimed by r
				readonly $path: K;
			}
		}
		// claimed by r
		export type Unit<G extends GrammarMap> = Text<G, 'type.expression.unit'>;
	}
	export namespace Primitive {
		export namespace Floating {
			// claimed by r
			export type Float32<G extends GrammarMap> = Text<G, 'type.primitive.floating.float32'>;
		}
		export type Integral<G extends GrammarMap> = Modified<Text<G, 'type.primitive.integral'>, 'unsigned'>;
		export namespace Integral {
			// claimed by r
			export type Int128<G extends GrammarMap> = Text<G, 'type.primitive.integral.int128'>;
			// claimed by r
			export type Int16<G extends GrammarMap> = Text<G, 'type.primitive.integral.int16'>;
			// claimed by r
			export type Int32<G extends GrammarMap> = Text<G, 'type.primitive.integral.int32'>;
			// claimed by r
			export type Int64<G extends GrammarMap> = Text<G, 'type.primitive.integral.int64'>;
			// claimed by r
			export type Int8<G extends GrammarMap> = Text<G, 'type.primitive.integral.int8'>;
			// claimed by r
			export type Size<G extends GrammarMap> = Text<G, 'type.primitive.integral.size'>;
		}
	}
	export interface Qualified<G extends GrammarMap, K extends Under<'type.qualified'> = 'type.qualified'> extends SubKindOf<V.Type<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly trait?: Slot<G, K, 'trait', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
}
