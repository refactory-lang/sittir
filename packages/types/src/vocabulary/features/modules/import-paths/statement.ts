import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Statement {
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> {
		readonly argument?: Slot<
			G,
			K,
			'argument',
			| V.Identifier.Any<G>
			| V.Declaration.Import.Specifier<G>
			| V.Declaration.Import.List.Any<G>
			| V.Declaration.Import.Wildcard<G>
			| string
		>;
	}
}
