import type { GrammarMap } from '../../../../../map.ts';
import type { Modifier, Under } from '../../../../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly abstract?: Modifier;
		}
	}
}
