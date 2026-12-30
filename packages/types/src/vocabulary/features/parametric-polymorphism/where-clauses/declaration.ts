import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		// r only
	}
	export namespace Function {
		export interface Signature<G extends GrammarMap, K extends Under<'declaration.function.signature'> = 'declaration.function.signature'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
			// r only
		}
	}
	export namespace Type {
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
			// rt only
		}
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
				// r only
			}
		}
	}
	export namespace Type {
		export interface Struct<G extends GrammarMap, K extends Under<'declaration.type.struct'> = 'declaration.type.struct'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
	}
}
