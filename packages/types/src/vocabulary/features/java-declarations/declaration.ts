import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, RefinedBy, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap, K extends Under<'declaration.parameter.receiver'> = 'declaration.parameter.receiver'> {
			readonly qualifier?: Slot<G, K, 'qualifier', V.Identifier<G> | V.Identifier.Qualified<G>>;
		}
		export interface Variadic<G extends GrammarMap, K extends Under<'declaration.parameter.variadic'> = 'declaration.parameter.variadic'> {
			readonly split?: number;
		}
	}
	export interface Constant<G extends GrammarMap, K extends Under<'declaration.constant'> = 'declaration.constant'> {
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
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
			export namespace Compact {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.constructor.compact.private'> = 'declaration.member.constructor.compact.private'> extends RefinedBy<V.Declaration.Member.Constructor.Compact<G, K>, V.Modifier.Visibility.Private<G>> {
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.constructor.compact.protected'> = 'declaration.member.constructor.compact.protected'> extends RefinedBy<V.Declaration.Member.Constructor.Compact<G, K>, V.Modifier.Visibility.Protected<G>> {
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.constructor.compact.public'> = 'declaration.member.constructor.compact.public'> extends RefinedBy<V.Declaration.Member.Constructor.Compact<G, K>, V.Modifier.Visibility.Public<G>> {
					readonly $path: K;
				}
			}
		}
		export interface EnumMember<G extends GrammarMap, K extends Under<'declaration.member.enum_member'> = 'declaration.member.enum_member'> {
			readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G>>[];
			readonly members?: Slot<G, K, 'members', V.Declaration.Member.AnyWithStatement<G>>[];
		}
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly transient?: Flag;
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly split?: number;
			readonly strictfp?: Flag;
			readonly synchronized?: Flag;
		}
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly defaultValue?: Slot<G, K, 'defaultValue', V.Expression.Any<G> | V.Attribute.Any<G>>;
			}
		}
	}
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly nonSealed?: Flag;
			readonly permitting?: Slot<G, K, 'permitting', V.Type.Any<G>>[];
			readonly sealed?: Flag;
			readonly static?: Flag;
			readonly strictfp?: Flag;
		}
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly strictfp?: Flag;
		}
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly nonSealed?: Flag;
			readonly permitting?: Slot<G, K, 'permitting', V.Type.Any<G>>[];
			readonly sealed?: Flag;
			readonly strictfp?: Flag;
		}
		export namespace Interface {
			export interface Annotation<G extends GrammarMap, K extends Under<'declaration.type.interface.annotation'> = 'declaration.type.interface.annotation'> extends SubKindOf<V.Declaration.Type.Interface<G, K>> {
				readonly $path: K;
			}
			export namespace Annotation {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.type.interface.annotation.private'> = 'declaration.type.interface.annotation.private'> extends RefinedBy<V.Declaration.Type.Interface.Annotation<G, K>, V.Modifier.Visibility.Private<G>> {
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.type.interface.annotation.protected'> = 'declaration.type.interface.annotation.protected'> extends RefinedBy<V.Declaration.Type.Interface.Annotation<G, K>, V.Modifier.Visibility.Protected<G>> {
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.type.interface.annotation.public'> = 'declaration.type.interface.annotation.public'> extends RefinedBy<V.Declaration.Type.Interface.Annotation<G, K>, V.Modifier.Visibility.Public<G>> {
					readonly $path: K;
				}
			}
		}
	}
}
