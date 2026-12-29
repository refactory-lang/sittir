import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as Fields from '../../../read/fields.ts';
export namespace Declaration {
	export interface Export<G extends GrammarMap, K extends Under<'declaration.export'> = 'declaration.export'> extends SubKindOf<V.Declaration<G, K>> {
		readonly $path: K;
	}
	export namespace Export {
		export interface Namespace<G extends GrammarMap, K extends Under<'declaration.export.namespace'> = 'declaration.export.namespace'> extends SubKindOf<V.Declaration.Export<G, K>>, Fields.Declaration.Named {
			// claimed by t
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G>>;
		}
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.export.specifier'> = 'declaration.export.specifier'> extends SubKindOf<V.Declaration.Export<G, K>>, Fields.Declaration.Named {
			// claimed by t
			readonly $path: K;
			readonly export?: Slot<G, K, 'export', V.Identifier.Any<G> | V.Literal.String<G>>;
			readonly local?: Slot<G, K, 'local', V.Identifier.Any<G> | V.Literal.String<G>>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.String<G>>;
		}
	}
	export namespace Import {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.import.alias'> = 'declaration.import.alias'> extends SubKindOf<V.Declaration.Import<G, K>>, Fields.HasModule, Fields.Declaration.Named {
			// claimed by t
			readonly $path: K;
			readonly module?: Slot<G, K, 'module', V.Literal.String<G>>;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly path?: Slot<G, K, 'path', V.Identifier.Any<G>>;
		}
		export interface Clause<G extends GrammarMap, K extends Under<'declaration.import.clause'> = 'declaration.import.clause'> extends SubKindOf<V.Declaration.Import<G, K>>, Fields.Named {
			// claimed by t
			readonly $path: K;
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly specifiers?: Slot<G, K, 'specifiers', V.Declaration.Import.Namespace<G> | V.Declaration.Import.Specifier<G>>[];
		}
	}
}
