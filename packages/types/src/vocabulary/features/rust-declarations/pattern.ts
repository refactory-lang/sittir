import type { GrammarMap } from '../../map.ts';
import type { Flag, Under } from '../../utils.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> {
			readonly byReference?: Flag;
			readonly exclusive?: Flag;
			readonly mutable?: Flag;
		}
	}
}
