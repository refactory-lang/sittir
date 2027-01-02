import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Delegate<G extends GrammarMap, K extends Under<'declaration.type.delegate'> = 'declaration.type.delegate'> extends SubKindOf<V.Declaration<G, K>> {
			readonly $path: K;
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
			readonly hiding?: Modifier;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
			readonly returnType: Slot<G, K, 'returnType', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
			readonly typeParameters?: Slot<G, K, 'typeParameters', V.Declaration.TypeParameter.Any<G>>[];
			readonly unsafe?: Modifier;
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export interface Struct<G extends GrammarMap, K extends Under<'declaration.type.struct'> = 'declaration.type.struct'> {
			readonly byRefLike?: Modifier;
			readonly hiding?: Modifier;
			readonly partial?: Modifier;
			readonly readonly?: Modifier;
			readonly unsafe?: Modifier;
		}
		export namespace Struct {
			export interface Record<G extends GrammarMap, K extends Under<'declaration.type.struct.record'> = 'declaration.type.struct.record'> extends SubKindOf<V.Declaration.Type.Struct<G, K>> {
				readonly $path: K;
			}
		}
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G>>[];
			readonly hiding?: Modifier;
			readonly partial?: Modifier;
			readonly unsafe?: Modifier;
		}
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly hiding?: Modifier;
		}
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly hiding?: Modifier;
			readonly partial?: Modifier;
		}
	}
	export namespace Module {
		export interface FileScoped<G extends GrammarMap, K extends Under<'declaration.module.file_scoped'> = 'declaration.module.file_scoped'> extends SubKindOf<V.Declaration.Module<G, K>> {
			readonly $path: K;
		}
	}
	export namespace Member {
		export namespace Accessor {
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly readonly?: Modifier;
			}
			export namespace Setter {
				export interface Init<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.init'> = 'declaration.member.accessor.setter.init'> extends SubKindOf<V.Declaration.Member.Accessor.Setter<G, K>> {
					readonly $path: K;
				}
				export namespace Init {
					export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.init.signature'> = 'declaration.member.accessor.setter.init.signature'> extends SubKindOf<V.Declaration.Member.Accessor.Setter.Init<G, K>> {
						readonly $path: K;
					}
				}
			}
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly readonly?: Modifier;
			}
		}
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> {
			readonly static?: Modifier;
			readonly unsafe?: Modifier;
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export interface Destructor<G extends GrammarMap> {
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export interface Operator<G extends GrammarMap, K extends Under<'declaration.member.operator'> = 'declaration.member.operator'> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			readonly static?: Modifier;
			readonly abstract?: Modifier;
			readonly final?: Modifier;
			readonly override?: Modifier;
			readonly unsafe?: Modifier;
			readonly virtual?: Modifier;
		}
		export interface Event<G extends GrammarMap, K extends Under<'declaration.member.event'> = 'declaration.member.event'> {
			readonly final?: Modifier;
			readonly hiding?: Modifier;
			readonly override?: Modifier;
			readonly partial?: Modifier;
			readonly readonly?: Modifier;
			readonly unsafe?: Modifier;
			readonly virtual?: Modifier;
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export namespace Event {
			export namespace Signature {
				export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.event.signature.abstract'> = 'declaration.member.event.signature.abstract'> extends SubKindOf<V.Declaration.Member.Event<G, K>> {
					readonly $path: K;
				}
			}
		}
		export interface Index<G extends GrammarMap, K extends Under<'declaration.member.index'> = 'declaration.member.index'> {
			readonly final?: Modifier;
			readonly hiding?: Modifier;
			readonly override?: Modifier;
			readonly partial?: Modifier;
			readonly readonly?: Modifier;
			readonly unsafe?: Modifier;
			readonly virtual?: Modifier;
			readonly extern?: Modifier<V.Extern<G>>;
		}
		export namespace Index {
			export namespace Signature {
				export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.index.signature.abstract'> = 'declaration.member.index.signature.abstract'> extends SubKindOf<V.Declaration.Member.Index<G, K>> {
					readonly $path: K;
				}
			}
		}
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly fixed?: Modifier;
			readonly hiding?: Modifier;
			readonly required?: Modifier;
			readonly unsafe?: Modifier;
		}
		export namespace Field {
			export interface Event<G extends GrammarMap, K extends Under<'declaration.member.field.event'> = 'declaration.member.field.event'> {
				readonly final?: Modifier;
				readonly partial?: Modifier;
				readonly virtual?: Modifier;
				readonly extern?: Modifier<V.Extern<G>>;
			}
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly hiding?: Modifier;
			readonly partial?: Modifier;
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly final?: Modifier;
			readonly hiding?: Modifier;
			readonly partial?: Modifier;
			readonly readonly?: Modifier;
			readonly required?: Modifier;
			readonly unsafe?: Modifier;
			readonly extern?: Modifier<V.Extern<G>>;
		}
	}
	export interface Constant<G extends GrammarMap, K extends Under<'declaration.constant'> = 'declaration.constant'> {
		readonly hiding?: Modifier;
	}
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly static?: Modifier;
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly extension?: Modifier;
		readonly scoped?: Modifier;
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly length?: Slot<G, K, 'length', V.Expression.Any<G> | V.Argument.Any<G>>;
	}
}
