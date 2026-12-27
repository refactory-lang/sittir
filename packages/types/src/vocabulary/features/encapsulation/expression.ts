import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Expression {
	export interface Member<G extends GrammarMap, K extends Under<'expression.member'> = 'expression.member'> {
		readonly privateName?: Modifier;
		// t only
	}
}
