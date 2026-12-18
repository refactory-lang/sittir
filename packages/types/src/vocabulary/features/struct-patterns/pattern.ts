import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Expression {
		export namespace Call {
			export interface Construct<G extends GrammarMap, K extends Under<'pattern.expression.call.construct'> = 'pattern.expression.call.construct'> extends SubKindOf<V.Pattern<G, K>> {
				readonly $path: K;
				readonly arguments?: Slot<G, K, 'arguments', V.Pattern.Any<G>>[];
				readonly fields?: Slot<G, K, 'fields', V.Pattern.Any<G>>[];
				readonly type?: Slot<
					G,
					K,
					'type',
					| V.Identifier<G>
					| V.Identifier.Qualified<G>
					| V.Identifier.Any<G>
					| V.Type.Expression.Instantiation.Turbofish<G>
					| string
				>;
			}
		}
	}
	export interface Struct<G extends GrammarMap, K extends Under<'pattern.struct'> = 'pattern.struct'> extends SubKindOf<V.Pattern<G, K>> {
		readonly $path: K;
	}
	export namespace Struct {
		export interface Field<G extends GrammarMap, K extends Under<'pattern.struct.field'> = 'pattern.struct.field'> extends SubKindOf<V.Pattern.Struct<G, K>> {
			// claimed by pr
			readonly $path: K;
			readonly byReference?: Flag;
			readonly mutable?: Flag;
			readonly member: Slot<G, K, 'member', V.Identifier.Any<G>>;
			readonly pattern?: Slot<G, K, 'pattern', V.Pattern.Any<G>>;
		}
	}
}
