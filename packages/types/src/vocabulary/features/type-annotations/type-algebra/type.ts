import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { Flag, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export interface Conditional<G extends GrammarMap, K extends Under<'type.conditional'> = 'type.conditional'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly alternative: Slot<G, K, 'alternative', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly checkType: Slot<G, K, 'checkType', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly consequence: Slot<G, K, 'consequence', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly extendsType: Slot<G, K, 'extendsType', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export namespace Declaration {
		export interface TypeParameter<G extends GrammarMap, K extends Under<'type.declaration.type_parameter'> = 'type.declaration.type_parameter'> extends SubKindOf<V.Type<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly bounds?: Slot<G, K, 'bounds', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
	// claimed by t
	export type Existential<G extends GrammarMap> = Text<G, 'type.existential'>;
	export namespace Function {
		export interface Constructor<G extends GrammarMap, K extends Under<'type.function.constructor'> = 'type.function.constructor'> extends SubKindOf<V.Type.Function<G, K>, 'parameters' | 'typeParameters'> {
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
	export interface IndexedAccess<G extends GrammarMap, K extends Under<'type.indexed_access'> = 'type.indexed_access'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly indexType: Slot<G, K, 'indexType', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly objectType: Slot<G, K, 'objectType', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export interface Infer<G extends GrammarMap, K extends Under<'type.infer'> = 'type.infer'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export interface Intersection<G extends GrammarMap, K extends Under<'type.intersection'> = 'type.intersection'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly left?: Slot<G, K, 'left', V.Identifier.Any<G> | V.Type.Any<G>>;
		readonly right: Slot<G, K, 'right', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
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
	export interface Object<G extends GrammarMap, K extends Under<'type.object'> = 'type.object'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly closing: Slot<G, K, 'closing', string>;
		readonly members?: Slot<G, K, 'members', V.Declaration.Any<G> | V.Statement.Export.Any<G>>[];
		readonly opening: Slot<G, K, 'opening', string>;
	}
	export interface Operator<G extends GrammarMap, K extends Under<'type.operator'> = 'type.operator'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export namespace Operator {
		export interface Keyof<G extends GrammarMap, K extends Under<'type.operator.keyof'> = 'type.operator.keyof'> extends SubKindOf<V.Type.Operator<G, K>, 'type'> {
			// claimed by t
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export interface Readonly<G extends GrammarMap, K extends Under<'type.operator.readonly'> = 'type.operator.readonly'> extends SubKindOf<V.Type.Operator<G, K>, 'type'> {
			// claimed by t
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		// claimed by t
		export type Unique<G extends GrammarMap> = Text<G, 'type.operator.unique'>;
	}
	export interface Optional<G extends GrammarMap, K extends Under<'type.optional'> = 'type.optional'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export interface Parenthesized<G extends GrammarMap, K extends Under<'type.parenthesized'> = 'type.parenthesized'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export interface Predicate<G extends GrammarMap, K extends Under<'type.predicate'> = 'type.predicate'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Type.Primitive<G>>;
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
	export interface Query<G extends GrammarMap, K extends Under<'type.query'> = 'type.query'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly expression: Slot<G, K, 'expression', unknown>;
	}
	export interface Template<G extends GrammarMap, K extends Under<'type.template'> = 'type.template'> extends SubKindOf<V.Type<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly elements?: Slot<G, K, 'elements', unknown>[];
	}
}
