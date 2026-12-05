import type { GrammarMap } from '../../map.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export type AnyWithPattern<G extends GrammarMap> =
		| V.Expression.Any<G>
		| gate.In<G, features.DeclarationPatterns, V.Type.Any<G> | V.Pattern.Any<G>>;
}
