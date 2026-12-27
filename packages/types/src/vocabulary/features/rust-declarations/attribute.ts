import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export interface Attribute<G extends GrammarMap, K extends Under<'attribute'> = 'attribute'> {
	readonly inner?: Modifier;
	readonly tokens?: Slot<G, K, 'tokens', V.Macro.Group.Brace<G> | V.Macro.Group.Bracket<G> | V.Macro.Group.Paren<G>>;
	readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
}
