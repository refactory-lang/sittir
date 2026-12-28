import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as gate from '../../../utils.ts';
import type * as features from '../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly underlyingType?: Slot<G, K, 'underlyingType', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G> | gate.In<G, features.CsharpDeclarations, V.Expression.Call.Construct<G>>>;
		}
	}
}
