import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
			// r only
		}
	}
	export interface Extension<G extends GrammarMap, K extends Under<'declaration.extension'> = 'declaration.extension'> {
		readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
	}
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
		export namespace Interface {
			export interface Trait<G extends GrammarMap, K extends Under<'declaration.type.interface.trait'> = 'declaration.type.interface.trait'> {
				readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
			}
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
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
			readonly split?: number;
			// r only
		}
		export interface Struct<G extends GrammarMap, K extends Under<'declaration.type.struct'> = 'declaration.type.struct'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
		export interface Union<G extends GrammarMap, K extends Under<'declaration.type.union'> = 'declaration.type.union'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
	}
}
