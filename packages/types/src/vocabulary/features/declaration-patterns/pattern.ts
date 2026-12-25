import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> {
			readonly type?: Slot<G, K, 'type', V.Type.Any<G>>;
		}
	}
}
