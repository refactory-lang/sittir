import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Expression {
	export namespace Call {
		export interface Construct<G extends GrammarMap, K extends Under<'expression.call.construct'> = 'expression.call.construct'> extends SubKindOf<V.Expression.Call<G, K>, 'arguments' | 'callee'> {
			// claimed by t
			readonly $path: K;
			readonly arguments?: Slot<G, K, 'arguments', V.Expression.AnyWithArgument<G>>[];
			readonly callee: Slot<G, K, 'callee', V.Expression.AnyWithType<G>>;
		}
		export namespace Construct {
			export interface Bare<G extends GrammarMap, K extends Under<'expression.call.construct.bare'> = 'expression.call.construct.bare'> extends SubKindOf<V.Expression.Call.Construct<G, K>, 'arguments'> {
				// claimed by t
				readonly $path: K;
				readonly arguments?: never;
			}
		}
	}
	export interface Class<G extends GrammarMap, K extends Under<'expression.class'> = 'expression.class'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		readonly members: Slot<G, K, 'members', V.Declaration.Any<G> | V.Declaration.Member.StaticBlock<G> | string>[];
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
	}
}
