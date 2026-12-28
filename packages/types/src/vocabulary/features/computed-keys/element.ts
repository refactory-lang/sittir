import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Element {
	export interface Pair<G extends GrammarMap, K extends Under<'element.pair'> = 'element.pair'> {
		readonly computed?: Modifier;
		// t only
	}
}
