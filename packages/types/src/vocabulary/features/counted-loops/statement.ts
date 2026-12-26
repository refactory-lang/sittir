import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Statement {
	export namespace Loop {
		export interface Counted<G extends GrammarMap, K extends Under<'statement.loop.counted'> = 'statement.loop.counted'> extends SubKindOf<V.Statement.Loop<G, K>, 'statements'> {
			// claimed by t
			readonly $path: K;
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
			readonly condition?: Slot<G, K, 'condition', V.Expression.Any<G>>;
			readonly increment?: Slot<G, K, 'increment', V.Expression.Any<G> | gate.In<G, features.GoStatements, V.Statement.Any<G>>>;
			readonly initializer?: Slot<
				G,
				K,
				'initializer',
				| V.Declaration.Any<G>
				| V.Expression.Any<G>
				| V.Identifier.Any<G>
				| V.Literal.Any<G>
				| V.Statement.Empty<G>
				| gate.In<G, features.GoStatements, V.Statement.Any<G>>
			>;
		}
	}
}
