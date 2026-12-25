import type { GrammarMap } from '../../../map.ts';
import type * as gate from '../../../utils.ts';
import type * as features from '../../index.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export type AnyWithExpression<G extends GrammarMap> =
		| V.Type.Any<G>
		| gate.In<G, features.PythonTypeForms, V.Expression.Any<G>>;
}
