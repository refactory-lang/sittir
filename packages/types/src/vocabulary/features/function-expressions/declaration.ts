import type { GrammarMap } from '../../map.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export type FunctionExpression<G extends GrammarMap> = V.Expression.Function<G>;
}
