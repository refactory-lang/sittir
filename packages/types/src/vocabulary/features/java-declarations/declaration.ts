import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap, K extends Under<'declaration.parameter.receiver'> = 'declaration.parameter.receiver'> {
			readonly qualifier?: Slot<G, K, 'qualifier', V.Identifier.Simple<G> | V.Identifier.Qualified<G>>;
		}
		export interface Variadic<G extends GrammarMap, K extends Under<'declaration.parameter.variadic'> = 'declaration.parameter.variadic'> {
			readonly split?: number;
		}
	}
	export interface Module<G extends GrammarMap, K extends Under<'declaration.module'> = 'declaration.module'> {
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
	}
	export namespace Member {
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> {
			readonly receiver?: Slot<G, K, 'receiver', V.Declaration.Parameter.Receiver<G>>;
		}
		export namespace Constructor {
			export interface Compact<G extends GrammarMap, K extends Under<'declaration.member.constructor.compact'> = 'declaration.member.constructor.compact'> extends SubKindOf<V.Declaration.Member.Constructor<G, K>, 'parameters' | 'receiver'> {
				readonly $path: K;
				readonly parameters?: never;
				readonly receiver?: never;
			}
		}
		export interface EnumMember<G extends GrammarMap, K extends Under<'declaration.member.enum_member'> = 'declaration.member.enum_member'> {
			readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G>>[];
			readonly members?: Slot<G, K, 'members', V.Declaration.Member.AnyWithStatement<G>>[];
		}
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly transient?: Modifier;
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly split?: number;
			readonly strictfp?: Modifier;
			readonly synchronized?: Modifier;
		}
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly defaultValue?: Slot<G, K, 'defaultValue', V.Expression.Any<G> | V.Attribute.Any<G>>;
			}
		}
	}
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly nonSealed?: Modifier;
			readonly permitting?: Slot<G, K, 'permitting', V.Type.Any<G>>[];
			readonly sealed?: Modifier;
			readonly strictfp?: Modifier;
		}
		export namespace Class {
			export interface Record<G extends GrammarMap, K extends Under<'declaration.type.class.record'> = 'declaration.type.class.record'> {
				readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
			}
		}
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly strictfp?: Modifier;
		}
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly nonSealed?: Modifier;
			readonly permitting?: Slot<G, K, 'permitting', V.Type.Any<G>>[];
			readonly sealed?: Modifier;
			readonly strictfp?: Modifier;
		}
		export namespace Interface {
			export interface Annotation<G extends GrammarMap, K extends Under<'declaration.type.interface.annotation'> = 'declaration.type.interface.annotation'> extends SubKindOf<V.Declaration.Type.Interface<G, K>> {
				readonly $path: K;
			}
		}
	}
}
