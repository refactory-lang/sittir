import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface EnumMember<G extends GrammarMap, K extends Under<'declaration.member.enum_member'> = 'declaration.member.enum_member'> {
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		}
	}
	export interface TypeParameter<G extends GrammarMap, K extends Under<'declaration.type_parameter'> = 'declaration.type_parameter'> {
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
	}
}
