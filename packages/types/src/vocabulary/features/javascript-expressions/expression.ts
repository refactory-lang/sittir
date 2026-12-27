import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Collection {
		export interface Object<G extends GrammarMap, K extends Under<'expression.collection.object'> = 'expression.collection.object'> extends SubKindOf<V.Expression<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly properties?: Slot<
				G,
				K,
				'properties',
				| V.Declaration.Member.Accessor.Any<G>
				| V.Declaration.Member.Method.Any<G>
				| V.Element.Any<G>
				| V.Identifier.Any<G>
				| string
			>[];
		}
	}
	export interface Function<G extends GrammarMap, K extends Under<'expression.function'> = 'expression.function'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
		readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
		readonly statements: Slot<G, K, 'statements', V.Statement.Any<G>>[];
	}
	export interface Meta<G extends GrammarMap, K extends Under<'expression.meta'> = 'expression.meta'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
	}
	export interface Sequence<G extends GrammarMap, K extends Under<'expression.sequence'> = 'expression.sequence'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly expressions: Slot<G, K, 'expressions', V.Expression.Any<G>>[];
	}
}
