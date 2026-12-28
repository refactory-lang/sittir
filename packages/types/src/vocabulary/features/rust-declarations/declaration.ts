import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Import {
		export interface Package<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
	export namespace Member {
		export type Attribute<G extends GrammarMap> = V.Attribute.Any<G>;
		export interface EnumMember<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
	export interface Module<G extends GrammarMap> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
	}
	export namespace Module {
		export interface External<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Foreign<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
		export interface Global<G extends GrammarMap> {
			readonly accessLevel?: never;
		}
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly mutable?: Modifier;
		// r only
	}
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap, K extends Under<'declaration.parameter.receiver'> = 'declaration.parameter.receiver'> {
			readonly mutable?: Modifier;
			// r only
			readonly reference?: Modifier;
		}
		export interface Variadic<G extends GrammarMap, K extends Under<'declaration.parameter.variadic'> = 'declaration.parameter.variadic'> {
			readonly mutable?: Modifier;
		}
	}
	export namespace Type {
		export namespace Interface {
			export interface Trait<G extends GrammarMap> {
				readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			}
		}
		export interface Union<G extends GrammarMap> {
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly alternative?: Slot<G, K, 'alternative', V.Statement.Block<G>>;
		// r only
		readonly mutable?: Modifier;
		// r only
		readonly byReference?: Modifier;
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly safe?: Modifier;
		readonly unsafe?: Modifier;
	}
	export namespace Module {
		export interface Foreign<G extends GrammarMap, K extends Under<'declaration.module.foreign'> = 'declaration.module.foreign'> {
			readonly unsafe?: Modifier;
		}
	}
	export namespace Function {
		export interface Signature<G extends GrammarMap, K extends Under<'declaration.function.signature'> = 'declaration.function.signature'> {
			readonly safe?: Modifier;
		}
	}
	export namespace Member {
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly safe?: Modifier;
			}
		}
	}
	export interface Extension<G extends GrammarMap, K extends Under<'declaration.extension'> = 'declaration.extension'> {
		readonly unsafe?: Modifier;
	}
	export namespace Type {
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> {
			readonly split?: number;
		}
		export interface Union<G extends GrammarMap, K extends Under<'declaration.type.union'> = 'declaration.type.union'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
	}
}
