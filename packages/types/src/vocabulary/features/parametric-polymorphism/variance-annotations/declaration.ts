import type { GrammarMap } from '../../../map.ts';
import type { Modifier, Under } from '../../../utils.ts';
export namespace Declaration {
	export interface TypeParameter<G extends GrammarMap, K extends Under<'declaration.type_parameter'> = 'declaration.type_parameter'> {
		// t only
		readonly contravariant?: Modifier;
		// t only
		readonly covariant?: Modifier;
	}
}
