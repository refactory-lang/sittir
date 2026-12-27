import type { GrammarMap } from '../../../map.ts';
import type { Modifier, Under } from '../../../utils.ts';
export namespace Declaration {
	export interface Extension<G extends GrammarMap, K extends Under<'declaration.extension'> = 'declaration.extension'> {
		readonly negative?: Modifier;
	}
}
