import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Import<G extends GrammarMap, K extends Under<'declaration.import'> = 'declaration.import'> extends SubKindOf<V.Declaration<G, K>> {
		readonly $path: K;
	}
}
