import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Argument {
	export interface Named<G extends GrammarMap, K extends Under<'argument.named'> = 'argument.named'> extends SubKindOf<V.Argument<G, K>, 'value'> {
		// claimed by p
		readonly $path: K;
		readonly parameter: Slot<G, K, 'parameter', V.Identifier.Any<G>>;
		readonly value: Slot<G, K, 'value', V.Expression.Any<G> | V.Attribute.Any<G> | gate.In<G, features.ReferenceParameters, V.Argument.Input<G> | V.Argument.InputOutput<G> | V.Argument.Output<G>>>;
	}
}
