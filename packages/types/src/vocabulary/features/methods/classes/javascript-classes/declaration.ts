import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export type ClassExpression<G extends GrammarMap> = V.Expression.Class<G>;
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
		}
	}
}
