import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export namespace Call {
			export interface Macro<G extends GrammarMap, K extends Under<'pattern.expression.call.macro'> = 'pattern.expression.call.macro'> extends SubKindOf<V.Pattern<G, K>> {
				// claimed by r
				readonly $path: K;
				readonly arguments: Slot<G, K, 'arguments', V.Element.Macro.TokenTree.Delimited.Brace<G> | V.Element.Macro.TokenTree.Delimited.Bracket<G> | V.Element.Macro.TokenTree.Delimited.Paren<G>>;
				readonly callee: Slot<G, K, 'callee', V.Identifier.Any<G>>;
			}
		}
	}
}
