import type { GrammarMap } from '../../../map.ts';
import type { Modifier, Under } from '../../../utils.ts';
export namespace Statement {
	export interface Import<G extends GrammarMap, K extends Under<'statement.import'> = 'statement.import'> {
		readonly lazy?: Modifier;
		// p only
	}
}
