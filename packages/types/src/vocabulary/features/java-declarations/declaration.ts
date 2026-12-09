import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly dimensions?: number;
	}
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap, K extends Under<'declaration.parameter.receiver'> = 'declaration.parameter.receiver'> {
			readonly qualifier?: Slot<G, K, 'qualifier', V.Identifier<G> | V.Identifier.Qualified<G>>;
		}
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly dimensions?: number;
	}
	export namespace Member {
		export namespace Constructor {
			export interface Compact<G extends GrammarMap, K extends Under<'declaration.member.constructor.compact'> = 'declaration.member.constructor.compact'> extends SubKindOf<V.Declaration.Member.Constructor<G, K>> {
				readonly $path: K;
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
			readonly dimensions?: number;
			readonly strictfp?: Flag;
			readonly synchronized?: Flag;
		}
	}
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly nonSealed?: Flag;
			readonly permitting?: Slot<G, K, 'permitting', V.Type.Any<G>>[];
			readonly sealed?: Flag;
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
		}
	}
}
