import type { GrammarMap } from '../../map.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export type Or<G extends GrammarMap> = V.Pattern.Expression.Binary.Logical.Or<G>;
}
