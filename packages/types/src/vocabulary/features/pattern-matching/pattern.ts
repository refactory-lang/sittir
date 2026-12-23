import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> {
			readonly pattern?: Slot<G, K, 'pattern', unknown>;
		}
	}
}
