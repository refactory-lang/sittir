import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Call {
		export interface Construct<G extends GrammarMap, K extends Under<'expression.call.construct'> = 'expression.call.construct'> {
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly members?: Slot<G, K, 'members', V.Declaration.Member.AnyWithStatement<G>>[];
			readonly object?: Slot<G, K, 'object', V.Expression.Any<G>>;
		}
	}
	export namespace Collection {
		export interface List<G extends GrammarMap, K extends Under<'expression.collection.list'> = 'expression.collection.list'> {
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		}
	}
}
