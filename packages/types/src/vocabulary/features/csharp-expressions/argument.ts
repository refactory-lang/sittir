import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Argument {
	export interface Positional<G extends GrammarMap, K extends Under<'argument.positional'> = 'argument.positional'> extends SubKindOf<V.Argument<G, K>, 'value'> {
		readonly $path: K;
		readonly parameter: Slot<G, K, 'parameter', V.Identifier.Any<G>>;
		readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
	}
}
