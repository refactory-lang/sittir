import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Pattern {
	export namespace Element {
		export interface Pair<G extends GrammarMap, K extends Under<'pattern.element.pair'> = 'pattern.element.pair'> {
			readonly computed?: Modifier;
		}
	}
}
