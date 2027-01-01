import type { GrammarMap } from '../../../map.ts';
import type { Modifier, ModifierOf, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Field {
			export interface Definite<G extends GrammarMap, K extends Under<'declaration.member.field.definite'> = 'declaration.member.field.definite'> extends SubKindOf<V.Declaration.Member.Field<G, K>>, ModifierOf<'presence'> {
				readonly $path: K;
			}
		}
		export namespace Property {
			export interface Definite<G extends GrammarMap, K extends Under<'declaration.member.property.definite'> = 'declaration.member.property.definite'> extends SubKindOf<V.Declaration.Member.Property<G, K>>, ModifierOf<'presence'> {
				readonly $path: K;
			}
		}
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly definite?: Modifier;
	}
}
