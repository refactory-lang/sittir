import type { GrammarMap, Slot } from '../../../map.ts';
import type * as V from '../../../index.ts';
export namespace AccessLevel {
	export namespace Public {
		export interface Restricted<G extends GrammarMap, K extends string = string> {
			readonly path: Slot<G, K, 'path', V.Identifier.Any<G>>;
		}
	}
}
