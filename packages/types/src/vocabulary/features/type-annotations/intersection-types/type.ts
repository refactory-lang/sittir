import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Binary {
			export namespace Logical {
				export interface And<G extends GrammarMap, K extends Under<'type.expression.binary.logical.and'> = 'type.expression.binary.logical.and'> extends SubKindOf<V.Type.Expression<G, K>> {
					// claimed by t
					readonly $path: K;
					readonly types: Slot<G, K, 'types', V.Identifier.Any<G> | V.Type.Any<G>>[];
				}
			}
		}
	}
	export type Intersection<G extends GrammarMap> = V.Type.Expression.Binary.Logical.And<G>;
}
