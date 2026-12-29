import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Expression {
	export namespace Collection {
		export namespace List {
			export interface Bare<G extends GrammarMap, K extends Under<'expression.collection.list.bare'> = 'expression.collection.list.bare'> extends SubKindOf<V.Expression.Collection.List<G, K>> {
				readonly $path: K;
			}
			export interface Inferred<G extends GrammarMap, K extends Under<'expression.collection.list.inferred'> = 'expression.collection.list.inferred'> extends SubKindOf<V.Expression.Collection.List<G, K>> {
				readonly $path: K;
			}
			export interface StackAllocated<G extends GrammarMap, K extends Under<'expression.collection.list.stack_allocated'> = 'expression.collection.list.stack_allocated'> extends SubKindOf<V.Expression.Collection.List<G, K>> {
				readonly $path: K;
			}
		}
	}
	export interface Declaration<G extends GrammarMap, K extends Under<'expression.declaration'> = 'expression.declaration'> extends SubKindOf<V.Expression<G, K>>, Fields.Named {
		readonly $path: K;
		readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Pattern.Any<G>>;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
	}
	export interface Makeref<G extends GrammarMap, K extends Under<'expression.makeref'> = 'expression.makeref'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
	export interface Reftype<G extends GrammarMap, K extends Under<'expression.reftype'> = 'expression.reftype'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', V.Expression.Any<G>>;
	}
	export interface Refvalue<G extends GrammarMap, K extends Under<'expression.refvalue'> = 'expression.refvalue'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
		readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
	}
	export namespace Subscript {
		export interface Implicit<G extends GrammarMap, K extends Under<'expression.subscript.implicit'> = 'expression.subscript.implicit'> extends SubKindOf<V.Expression.Subscript<G, K>, 'object'> {
			readonly $path: K;
			readonly object?: never;
		}
	}
	export namespace Unary {
		export interface FromEnd<G extends GrammarMap, K extends Under<'expression.unary.from_end'> = 'expression.unary.from_end'> extends SubKindOf<V.Expression.Unary<G, K>> {
			readonly $path: K;
		}
	}
	export interface With<G extends GrammarMap, K extends Under<'expression.with'> = 'expression.with'> extends SubKindOf<V.Expression<G, K>> {
		readonly $path: K;
		readonly fields?: Slot<G, K, 'fields', V.Element.Struct.Field<G>>[];
		readonly object: Slot<G, K, 'object', V.Expression.Any<G>>;
	}
	export interface Function<G extends GrammarMap, K extends Under<'expression.function'> = 'expression.function'> {
		readonly static?: Modifier;
	}
	export interface Interpolation<G extends GrammarMap, K extends Under<'expression.interpolation'> = 'expression.interpolation'> {
		readonly alignment?: Slot<G, K, 'alignment', V.Expression.Any<G>>;
	}
	export interface Lambda<G extends GrammarMap, K extends Under<'expression.lambda'> = 'expression.lambda'> {
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
	}
}
