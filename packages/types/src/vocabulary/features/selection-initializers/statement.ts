import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface If<G extends GrammarMap, K extends Under<'statement.if'> = 'statement.if'> {
		readonly initializer?: Slot<G, K, 'initializer', V.Statement.Any<G>>;
	}
	export interface Switch<G extends GrammarMap, K extends Under<'statement.switch'> = 'statement.switch'> {
		readonly initializer?: Slot<G, K, 'initializer', V.Statement.Any<G>>;
	}
}
