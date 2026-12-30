import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export interface Operator<G extends GrammarMap, K extends Under<'declaration.member.operator'> = 'declaration.member.operator'> {
			readonly checked?: Modifier;
		}
	}
}
