import type { GrammarMap } from './map.ts';
import type { SubKindOf, Under } from './utils.ts';
import type * as V from './index.ts';
export interface Clause<G extends GrammarMap, K extends Under<'clause'> = 'clause'> {
	readonly $path: K;
}

export interface ClauseSynonyms {
	readonly bounds: 'constraint';
	readonly case: 'arm';
	readonly catch: 'except' | 'rescue';
	readonly wildcard: 'glob';
}

export namespace Clause {
	export interface Case<G extends GrammarMap, K extends Under<'clause.case'> = 'clause.case'> extends SubKindOf<V.Clause<G, K>> {
		readonly $path: K;
	}
}
