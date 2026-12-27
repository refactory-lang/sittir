import type { GrammarMap } from '../../../map.ts';
export namespace AccessLevel {
	export namespace Public {
		export interface Internal<G extends GrammarMap, K extends string = string> {}
	}
}
