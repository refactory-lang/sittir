import type { GrammarMap } from '../../../map.ts';
import type { RefinedBy, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Statement {
	export namespace Import {
		export namespace Public {
			export interface Restricted<G extends GrammarMap, K extends Under<'statement.import.public.restricted'> = 'statement.import.public.restricted'> extends RefinedBy<V.Statement.Import.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
				// claimed by r
				readonly $path: K;
			}
		}
	}
}
