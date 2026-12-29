import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export interface Destructor<G extends GrammarMap, K extends Under<'declaration.member.destructor'> = 'declaration.member.destructor'> extends SubKindOf<V.Declaration<G, K>>, Fields.Declaration.Named {
			readonly $path: K;
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
	}
}
