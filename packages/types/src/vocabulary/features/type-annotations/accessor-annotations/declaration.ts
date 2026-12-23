import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly type?: Slot<
					G,
					K,
					'type',
					| V.Identifier.Any<G>
					| V.Literal.Any<G>
					| V.Type.AnyWithExpression<G>
				>;
			}
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly type?: Slot<
				G,
				K,
				'type',
				| V.Identifier.Any<G>
				| V.Literal.Any<G>
				| V.Type.AnyWithExpression<G>
			>;
		}
	}
}
