import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Clause {
	export namespace Comprehension {
		export interface Group<G extends GrammarMap, K extends Under<'clause.comprehension.group'> = 'clause.comprehension.group'> extends SubKindOf<V.Clause.Comprehension<G, K>> {
			readonly $path: K;
			readonly body: Slot<G, K, 'body', V.Expression.Any<G>>;
			readonly key: Slot<G, K, 'key', V.Expression.Any<G>>;
		}
		export interface Into<G extends GrammarMap, K extends Under<'clause.comprehension.into'> = 'clause.comprehension.into'> extends SubKindOf<V.Clause.Comprehension<G, K>> {
			readonly $path: K;
			readonly body: Slot<G, K, 'body', V.Expression.Any<G> | V.Clause.Comprehension.Group<G>>;
			readonly clauses?: Slot<G, K, 'clauses', V.Clause.Comprehension.Any<G>>[];
			readonly target: Slot<G, K, 'target', V.Identifier.Any<G>>;
		}
		export interface Join<G extends GrammarMap, K extends Under<'clause.comprehension.join'> = 'clause.comprehension.join'> extends SubKindOf<V.Clause.Comprehension<G, K>> {
			readonly $path: K;
			readonly into?: Slot<G, K, 'into', V.Identifier.Any<G>>;
			readonly iterable: Slot<G, K, 'iterable', V.Expression.Any<G>>;
			readonly left: Slot<G, K, 'left', V.Expression.Any<G>>;
			readonly right: Slot<G, K, 'right', V.Expression.Any<G>>;
			readonly target: Slot<G, K, 'target', V.Identifier.Any<G>>;
			readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
		}
		export interface Let<G extends GrammarMap, K extends Under<'clause.comprehension.let'> = 'clause.comprehension.let'> extends SubKindOf<V.Clause.Comprehension<G, K>>, Fields.Named {
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
		}
		export interface Sort<G extends GrammarMap, K extends Under<'clause.comprehension.sort'> = 'clause.comprehension.sort'> extends SubKindOf<V.Clause.Comprehension<G, K>> {
			readonly $path: K;
			readonly orderings: Slot<G, K, 'orderings', V.Element.Ordering.Any<G>>[];
		}
		export interface For<G extends GrammarMap, K extends Under<'clause.comprehension.for'> = 'clause.comprehension.for'> {
			readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
		}
	}
}
