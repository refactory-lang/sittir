import type { GrammarMap } from '../../map.ts';
export namespace AccessLevel {
	export interface Private<G extends GrammarMap, K extends string = string> {}
	export interface Public<G extends GrammarMap, K extends string = string> {}
}
