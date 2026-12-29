import type { GrammarMap } from '../../../../map.ts';
import type { Modifier, Under } from '../../../../utils.ts';
export namespace Declaration {
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly static?: Modifier;
		}
	}
}
