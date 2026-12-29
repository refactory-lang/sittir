import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as gate from '../../../utils.ts';
import type * as features from '../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export interface Module<G extends GrammarMap, K extends Under<'declaration.module'> = 'declaration.module'> extends SubKindOf<V.Declaration<G, K>>, Fields.Named {
		// claimed by rt
		readonly $path: K;
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G>>;
		readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G> | gate.In<G, features.JavaModules, V.Clause.Module.Any<G>>>[];
	}
}
