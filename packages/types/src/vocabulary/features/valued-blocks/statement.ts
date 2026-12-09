import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Block<G extends GrammarMap, K extends Under<'statement.block'> = 'statement.block'> {
		readonly trailingExpression?: Slot<G, K, 'trailingExpression', V.Expression.Any<G>>;
		// r only
	}
	export interface If<G extends GrammarMap, K extends Under<'statement.if'> = 'statement.if'> {
		readonly trailingExpression?: Slot<G, K, 'trailingExpression', V.Expression.Any<G>>;
		// r only
	}
	export interface Loop<G extends GrammarMap, K extends Under<'statement.loop'> = 'statement.loop'> {
		readonly trailingExpression?: Slot<G, K, 'trailingExpression', V.Expression.Any<G>>;
		// r only
	}
}
