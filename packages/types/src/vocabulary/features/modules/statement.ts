import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> extends SubKindOf<V.Statement<G, K>> {
		// claimed by prt
		readonly $path: K;
		readonly argument?: Slot<
			G,
			K,
			'argument',
			| V.Identifier.Any<G>
			| V.Declaration.Import.Specifier<G>
			| V.Clause.Import.List.Any<G>
			| V.Clause.Import.Wildcard<G>
			| string
		>;
		// r only
		readonly attributes?: Slot<G, K, 'attributes', V.Clause.Import.Attributes.Any<G>>;
		// t only
		readonly importClause?: Slot<G, K, 'importClause', V.Declaration.Import.Clause<G>>;
		// t only
		readonly module?: Slot<G, K, 'module', V.Literal.String<G>>;
		// t only
		readonly names?: Slot<G, K, 'names', V.Declaration.Import.Namespace<G> | V.Declaration.Import.Specifier<G> | V.Clause.Import.Wildcard<G> | V.Identifier.Qualified<G> | string>[];
		// p only
	}
}
