import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> {
			readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
		}
	}
	export interface Extension<G extends GrammarMap, K extends Under<'declaration.extension'> = 'declaration.extension'> {
		readonly bounds?: Slot<G, K, 'bounds', V.Element.Predicate.Any<G>>[];
	}
}
