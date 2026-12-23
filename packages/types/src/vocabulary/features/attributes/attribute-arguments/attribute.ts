import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export interface Attribute<G extends GrammarMap, K extends Under<'attribute'> = 'attribute'> {
	readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G> | V.Attribute.Any<G>>[];
}
