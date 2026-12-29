import type { GrammarMap } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export namespace Reference {
			export interface Raw<G extends GrammarMap, K extends Under<'type.expression.reference.raw'> = 'type.expression.reference.raw'> extends SubKindOf<V.Type.Expression.Reference<G, K>, 'exclusive' | 'lifetime'> {
				readonly $path: K;
				readonly writable?: Modifier;
			}
		}
	}
}
