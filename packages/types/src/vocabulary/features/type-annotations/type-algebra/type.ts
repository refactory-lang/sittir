import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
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
	export namespace Element {
		export interface Tuple<G extends GrammarMap, K extends Under<'type.element.tuple'> = 'type.element.tuple'> extends SubKindOf<V.Type<G, K>> {
			readonly $path: K;
		}
		export namespace Tuple {
			export interface Member<G extends GrammarMap, K extends Under<'type.element.tuple.member'> = 'type.element.tuple.member'> extends SubKindOf<V.Type.Element.Tuple<G, K>> {
				// claimed by t
				readonly $path: K;
				readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Pattern.Element.Spread<G>>;
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
			}
			export namespace Member {
				export interface Optional<G extends GrammarMap, K extends Under<'type.element.tuple.member.optional'> = 'type.element.tuple.member.optional'> extends SubKindOf<V.Type.Element.Tuple.Member<G, K>, 'name'> {
					// claimed by t
					readonly $path: K;
					readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
				}
			}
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
				readonly members?: Slot<G, K, 'members', V.Declaration.Any<G>>[];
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
		export interface Comprehension<G extends GrammarMap, K extends Under<'type.expression.comprehension'> = 'type.expression.comprehension'> extends SubKindOf<V.Type.Expression<G, K>> {
			readonly $path: K;
		}
		export namespace Comprehension {
			export interface Map<G extends GrammarMap, K extends Under<'type.expression.comprehension.map'> = 'type.expression.comprehension.map'> extends SubKindOf<V.Type.Expression.Comprehension<G, K>> {
				// claimed by t
				readonly $path: K;
				readonly nameType?: Slot<G, K, 'nameType', V.Identifier.Any<G> | V.Type.Any<G>>;
				readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
				readonly typeParameter: Slot<G, K, 'typeParameter', V.Type.Declaration.TypeParameter<G>>;
			}
			export namespace Map {
				export interface Mutable<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.mutable'> = 'type.expression.comprehension.map.mutable'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Mutable {
					export interface Optional<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.mutable.optional'> = 'type.expression.comprehension.map.mutable.optional'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Mutable<G, K>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Required<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.mutable.required'> = 'type.expression.comprehension.map.mutable.required'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Mutable<G, K>> {
						// claimed by t
						readonly $path: K;
					}
				}
				export interface Readonly<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.readonly'> = 'type.expression.comprehension.map.readonly'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Readonly {
					export interface Optional<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.readonly.optional'> = 'type.expression.comprehension.map.readonly.optional'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Readonly<G, K>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Required<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.readonly.required'> = 'type.expression.comprehension.map.readonly.required'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Readonly<G, K>> {
						// claimed by t
						readonly $path: K;
					}
				}
				export interface Optional<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.optional'> = 'type.expression.comprehension.map.optional'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Required<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.required'> = 'type.expression.comprehension.map.required'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
			}
		}
	}
	export type Intersection<G extends GrammarMap> = V.Type.Expression.Binary.Logical.And<G>;
	export type Mapped<G extends GrammarMap> = V.Type.Expression.Comprehension.Map.Any<G>;
	export interface Predicate<G extends GrammarMap, K extends Under<'type.predicate'> = 'type.predicate'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly parameter?: Slot<G, K, 'parameter', V.Identifier.Any<G> | V.Type.Primitive<G>>;
		readonly asserts?: Modifier;
		readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export namespace Primitive {
		export namespace Integral {
			// claimed by t
			export type Big<G extends GrammarMap> = Text<G, 'type.primitive.integral.big'>;
		}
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
