import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Statement {
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> {
		readonly names?: Slot<G, K, 'names', V.Declaration.Import.Namespace<G> | V.Declaration.Import.Specifier<G> | V.Clause.Import.Wildcard<G> | V.Identifier.Qualified<G> | string>[];
	}
	export namespace Import {
		export interface From<G extends GrammarMap, K extends Under<'statement.import.from'> = 'statement.import.from'> extends SubKindOf<V.Statement.Import<G, K>, 'module'> {
			// claimed by p
			readonly $path: K;
			readonly module: Slot<G, K, 'module', V.Clause.Import.Relative<G> | V.Identifier.Qualified<G>>;
		}
		export interface Future<G extends GrammarMap, K extends Under<'statement.import.future'> = 'statement.import.future'> extends SubKindOf<V.Statement.Import<G, K>> {
			// claimed by p
			readonly $path: K;
		}
	}
}
