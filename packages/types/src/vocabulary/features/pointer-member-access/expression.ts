import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Member {
		export interface Pointer<G extends GrammarMap, K extends Under<'expression.member.pointer'> = 'expression.member.pointer'> extends SubKindOf<V.Expression.Member<G, K>> {
			readonly $path: K;
		}
	}
}
