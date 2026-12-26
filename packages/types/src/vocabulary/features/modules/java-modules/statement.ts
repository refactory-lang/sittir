import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Statement {
	export namespace Import {
		export interface Module<
			G extends GrammarMap,
			K extends Under<'statement.import.module'> = 'statement.import.module'
		> extends SubKindOf<V.Statement.Import<G, K>> {
			readonly $path: K;
		}
	}
}
