import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Pattern {
	export namespace Element {
		export interface Struct<G extends GrammarMap, K extends Under<'pattern.element.struct'> = 'pattern.element.struct'> extends SubKindOf<V.Pattern<G, K>> {
			readonly $path: K;
		}
		export namespace Struct {
			export interface Field<G extends GrammarMap, K extends Under<'pattern.element.struct.field'> = 'pattern.element.struct.field'> extends SubKindOf<V.Pattern.Element.Struct<G, K>> {
				// claimed by pr
				readonly $path: K;
				readonly byReference?: Modifier;
				readonly mutable?: Modifier;
				readonly member: Slot<G, K, 'member', V.Identifier.Any<G>>;
				readonly pattern?: Slot<G, K, 'pattern', V.Pattern.Any<G>>;
			}
		}
	}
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
					| gate.In<G, features.JavaPatterns, V.Type.Expression.Instantiation<G>>
					| string
				>;
			}
		}
	}
}
