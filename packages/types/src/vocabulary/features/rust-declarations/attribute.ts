import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export interface Attribute<G extends GrammarMap, K extends Under<'attribute'> = 'attribute'> {
	readonly inner?: Flag;
	readonly tokens?: Slot<G, K, 'tokens', V.Element.Macro.TokenTree.Delimited.Brace<G> | V.Element.Macro.TokenTree.Delimited.Bracket<G> | V.Element.Macro.TokenTree.Delimited.Paren<G>>;
	readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
}
