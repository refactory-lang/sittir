import type { GrammarMap } from './map.ts';
import type { Under } from './utils.ts';
export interface Macro<G extends GrammarMap, K extends Under<'macro'> = 'macro'> {
	readonly $path: K;
}
