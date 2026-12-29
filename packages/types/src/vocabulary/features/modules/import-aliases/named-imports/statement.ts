import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Statement {
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> extends Fields.HasModule {
		readonly module?: Slot<G, K, 'module', V.Literal.String<G>>;
	}
}
