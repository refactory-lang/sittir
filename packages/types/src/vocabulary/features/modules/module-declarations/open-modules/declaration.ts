import type { GrammarMap } from '../../../../map.ts';
import type { Modifier, Under } from '../../../../utils.ts';
export namespace Declaration {
	export interface Module<G extends GrammarMap, K extends Under<'declaration.module'> = 'declaration.module'> {
		readonly reflective?: Modifier;
	}
}
