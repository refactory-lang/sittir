import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { Flag, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Declaration {
		export interface TypeParameter<G extends GrammarMap, K extends Under<'type.declaration.type_parameter'> = 'type.declaration.type_parameter'> extends SubKindOf<V.Type<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly bounds?: Slot<G, K, 'bounds', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
	export namespace Expression {
		export namespace Binary {
			export namespace Logical {
				export interface And<G extends GrammarMap, K extends Under<'type.expression.binary.logical.and'> = 'type.expression.binary.logical.and'> extends SubKindOf<V.Type.Expression<G, K>> {
					// claimed by t
					readonly $path: K;
					readonly types: Slot<G, K, 'types', V.Identifier.Any<G> | V.Type.Any<G>>[];
				}
			}
		}
		export namespace Collection {
			export interface Object<G extends GrammarMap, K extends Under<'type.expression.collection.object'> = 'type.expression.collection.object'> extends SubKindOf<V.Type.Expression<G, K>> {
				// claimed by t
				readonly $path: K;
				readonly closing: Slot<G, K, 'closing', string>;
				readonly members?: Slot<G, K, 'members', V.Declaration.Any<G> | V.Statement.Export.Any<G>>[];
				readonly opening: Slot<G, K, 'opening', string>;
			}
		}
		export interface Conditional<G extends GrammarMap, K extends Under<'type.expression.conditional'> = 'type.expression.conditional'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly alternative: Slot<G, K, 'alternative', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly checkType: Slot<G, K, 'checkType', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly consequence: Slot<G, K, 'consequence', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly extendsType: Slot<G, K, 'extendsType', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export namespace Function {
			export interface Constructor<G extends GrammarMap, K extends Under<'type.expression.function.constructor'> = 'type.expression.function.constructor'> extends SubKindOf<V.Type.Expression.Function<G, K>, 'parameters' | 'typeParameters'> {
				// claimed by t
				readonly $path: K;
				readonly parameters: Slot<
					G,
					K,
					'parameters',
					| V.Declaration.Parameter<G>
					| V.Declaration.Parameter.Private<G>
					| V.Declaration.Parameter.Protected<G>
					| V.Declaration.Parameter.Public<G>
					| V.Declaration.Parameter.Receiver<G>
				>[];
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
		}
		export interface Subscript<G extends GrammarMap, K extends Under<'type.expression.subscript'> = 'type.expression.subscript'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly indexType: Slot<G, K, 'indexType', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly objectType: Slot<G, K, 'objectType', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export interface Unary<G extends GrammarMap, K extends Under<'type.expression.unary'> = 'type.expression.unary'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export namespace Unary {
			export interface Keyof<G extends GrammarMap, K extends Under<'type.expression.unary.keyof'> = 'type.expression.unary.keyof'> extends SubKindOf<V.Type.Expression.Unary<G, K>, 'type'> {
				// claimed by t
				readonly $path: K;
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
			export interface Readonly<G extends GrammarMap, K extends Under<'type.expression.unary.readonly'> = 'type.expression.unary.readonly'> extends SubKindOf<V.Type.Expression.Unary<G, K>, 'type'> {
				// claimed by t
				readonly $path: K;
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
			export interface Typeof<G extends GrammarMap, K extends Under<'type.expression.unary.typeof'> = 'type.expression.unary.typeof'> extends SubKindOf<V.Type.Expression.Unary<G, K>, 'type'> {
				// claimed by t
				readonly $path: K;
				readonly type?: never;
				readonly expression: Slot<G, K, 'expression', unknown>;
			}
			// claimed by t
			export type Unique<G extends GrammarMap> = Text<G, 'type.expression.unary.unique'>;
		}
	}
	export type Intersection<G extends GrammarMap> = V.Type.Expression.Binary.Logical.And<G>;
	export interface Literal<G extends GrammarMap, K extends Under<'type.literal'> = 'type.literal'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly value: Slot<G, K, 'value', unknown>;
	}
	export interface Mapped<G extends GrammarMap, K extends Under<'type.mapped'> = 'type.mapped'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly nameType?: Slot<G, K, 'nameType', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly typeParameter: Slot<G, K, 'typeParameter', V.Type.Declaration.TypeParameter<G>>;
	}
	export namespace Mapped {
		export interface Mutable<G extends GrammarMap, K extends Under<'type.mapped.mutable'> = 'type.mapped.mutable'> extends SubKindOf<V.Type.Mapped<G, K>> {
			// claimed by t
			readonly $path: K;
		}
		export namespace Mutable {
			export interface Optional<G extends GrammarMap, K extends Under<'type.mapped.mutable.optional'> = 'type.mapped.mutable.optional'> extends SubKindOf<V.Type.Mapped.Mutable<G, K>> {
				// claimed by t
				readonly $path: K;
			}
			export interface Required<G extends GrammarMap, K extends Under<'type.mapped.mutable.required'> = 'type.mapped.mutable.required'> extends SubKindOf<V.Type.Mapped.Mutable<G, K>> {
				// claimed by t
				readonly $path: K;
			}
		}
		export interface Readonly<G extends GrammarMap, K extends Under<'type.mapped.readonly'> = 'type.mapped.readonly'> extends SubKindOf<V.Type.Mapped<G, K>> {
			// claimed by t
			readonly $path: K;
		}
		export namespace Readonly {
			export interface Optional<G extends GrammarMap, K extends Under<'type.mapped.readonly.optional'> = 'type.mapped.readonly.optional'> extends SubKindOf<V.Type.Mapped.Readonly<G, K>> {
				// claimed by t
				readonly $path: K;
			}
			export interface Required<G extends GrammarMap, K extends Under<'type.mapped.readonly.required'> = 'type.mapped.readonly.required'> extends SubKindOf<V.Type.Mapped.Readonly<G, K>> {
				// claimed by t
				readonly $path: K;
			}
		}
		export interface Optional<G extends GrammarMap, K extends Under<'type.mapped.optional'> = 'type.mapped.optional'> extends SubKindOf<V.Type.Mapped<G, K>> {
			// claimed by t
			readonly $path: K;
		}
		export interface Required<G extends GrammarMap, K extends Under<'type.mapped.required'> = 'type.mapped.required'> extends SubKindOf<V.Type.Mapped<G, K>> {
			// claimed by t
			readonly $path: K;
		}
	}
	export interface Optional<G extends GrammarMap, K extends Under<'type.optional'> = 'type.optional'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export interface Predicate<G extends GrammarMap, K extends Under<'type.predicate'> = 'type.predicate'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly parameter?: Slot<G, K, 'parameter', V.Identifier.Any<G> | V.Type.Primitive<G>>;
		readonly asserts?: Flag;
		readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export namespace Primitive {
		// claimed by t
		export type Object<G extends GrammarMap> = Text<G, 'type.primitive.object'>;
		// claimed by t
		export type Symbol<G extends GrammarMap> = Text<G, 'type.primitive.symbol'>;
		// claimed by t
		export type Unchecked<G extends GrammarMap> = Text<G, 'type.primitive.unchecked'>;
		// claimed by t
		export type Unknown<G extends GrammarMap> = Text<G, 'type.primitive.unknown'>;
		// claimed by t
		export type Void<G extends GrammarMap> = Text<G, 'type.primitive.void'>;
	}
	export interface Template<G extends GrammarMap, K extends Under<'type.template'> = 'type.template'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly elements?: Slot<G, K, 'elements', unknown>[];
	}
}
