import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export namespace Block {
		export interface Checked<G extends GrammarMap, K extends Under<'statement.block.checked'> = 'statement.block.checked'> extends SubKindOf<V.Statement.Block<G, K>> {
			readonly $path: K;
		}
		export interface Unchecked<G extends GrammarMap, K extends Under<'statement.block.unchecked'> = 'statement.block.unchecked'> extends SubKindOf<V.Statement.Block<G, K>> {
			readonly $path: K;
		}
	}
}
