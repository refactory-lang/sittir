import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> extends SubKindOf<V.Pattern<G, K>>, Fields.Declaration.Named {
			// claimed by pr
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | gate.In<G, features.CsharpPatterns, V.Pattern.Expression.Collection.Tuple<G>>>;
		}
	}
}
