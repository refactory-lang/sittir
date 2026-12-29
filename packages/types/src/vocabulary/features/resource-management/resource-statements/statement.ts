import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as gate from '../../../utils.ts';
import type * as features from '../../index.ts';
export namespace Statement {
	export interface Resource<G extends GrammarMap, K extends Under<'statement.resource'> = 'statement.resource'> extends SubKindOf<V.Statement<G, K>> {
		// claimed by p
		readonly $path: K;
		readonly resources: Slot<
			G,
			K,
			'resources',
			V.Element.Resource<G> | gate.In<G, features.CsharpStatements | features.JavaStatements, V.Declaration.Variable<G> | V.Declaration.Variable.Constant<G> | V.Expression.Any<G>>
		>[];
		readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
	}
}
