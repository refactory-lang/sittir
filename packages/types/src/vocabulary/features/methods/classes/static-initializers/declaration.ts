import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface StaticBlock<G extends GrammarMap, K extends Under<'declaration.member.static_block'> = 'declaration.member.static_block'> extends SubKindOf<V.Declaration<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly statements: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
	}
}
