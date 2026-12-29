import type { GrammarMap, Slot } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Statement {
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> {
		readonly attributes?: Slot<G, K, 'attributes', V.Clause.Import.Attributes.Any<G>>;
		readonly importClause?: Slot<G, K, 'importClause', V.Declaration.Import.Clause<G>>;
	}
	export interface Export<G extends GrammarMap, K extends Under<'statement.export'> = 'statement.export'> extends SubKindOf<V.Statement<G, K>>, Fields.HasModule {
		// claimed by t
		readonly $path: K;
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		readonly declaration?: Slot<G, K, 'declaration', V.Declaration.Any<G> | V.Declaration.Import.Alias<G>>;
		readonly module?: Slot<G, K, 'module', V.Literal.String<G>>;
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
		readonly names?: Slot<G, K, 'names', V.Declaration.Export.Namespace<G> | V.Declaration.Export.Specifier<G>>[];
	}
	export namespace Export {
		export interface Assignment<G extends GrammarMap, K extends Under<'statement.export.assignment'> = 'statement.export.assignment'> extends SubKindOf<V.Statement<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly equals?: Modifier;
			readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
		}
		export interface Default<G extends GrammarMap, K extends Under<'statement.export.default'> = 'statement.export.default'> extends SubKindOf<V.Statement.Export<G, K>> {
			// claimed by t
			readonly $path: K;
		}
	}
}
