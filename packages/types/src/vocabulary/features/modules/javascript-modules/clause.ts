import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Clause {
	export interface Export<G extends GrammarMap, K extends Under<'clause.export'> = 'clause.export'> extends SubKindOf<V.Clause<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly specifiers?: Slot<G, K, 'specifiers', V.Clause.Export.Specifier<G>>[];
	}
	export namespace Export {
		export interface Namespace<G extends GrammarMap, K extends Under<'clause.export.namespace'> = 'clause.export.namespace'> extends SubKindOf<V.Clause.Export<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G>>;
		}
		export interface Specifier<G extends GrammarMap, K extends Under<'clause.export.specifier'> = 'clause.export.specifier'> extends SubKindOf<V.Clause.Export<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly alias?: Slot<G, K, 'alias', V.Identifier.Any<G> | V.Literal.String<G>>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G>>;
		}
	}
	export namespace Import {
		export interface Attributes<G extends GrammarMap, K extends Under<'clause.import.attributes'> = 'clause.import.attributes'> extends SubKindOf<V.Clause.Import<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly elements?: Slot<G, K, 'elements', V.Element.Any<G>>[];
		}
		export namespace Attributes {
			export interface Legacy<G extends GrammarMap, K extends Under<'clause.import.attributes.legacy'> = 'clause.import.attributes.legacy'> extends SubKindOf<V.Clause.Import.Attributes<G, K>> {
				// claimed by t
				readonly $path: K;
			}
		}
		export interface Names<G extends GrammarMap, K extends Under<'clause.import.names'> = 'clause.import.names'> extends SubKindOf<V.Clause.Import<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly specifiers?: Slot<
				G,
				K,
				'specifiers',
				| V.Clause.Import.Namespace<G>
				| V.Clause.Import.Specifier<G>
			>[];
			readonly default?: Slot<G, K, 'default', V.Identifier.Any<G>>;
		}
		export interface Namespace<G extends GrammarMap, K extends Under<'clause.import.namespace'> = 'clause.import.namespace'> extends SubKindOf<V.Clause.Import<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
		export interface Specifier<G extends GrammarMap, K extends Under<'clause.import.specifier'> = 'clause.import.specifier'> extends SubKindOf<V.Clause.Import<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly alias?: Slot<G, K, 'alias', V.Identifier.Any<G> | string>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G> | string>;
		}
	}
}
