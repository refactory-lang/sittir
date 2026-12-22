import type { GrammarMap } from '../../../map.ts';
import type { Flag, Under } from '../../../utils.ts';
export namespace Declaration {
	export namespace Import {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.import.alias'> = 'declaration.import.alias'> {
			readonly typeOnly?: Flag;
		}
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.import.specifier'> = 'declaration.import.specifier'> {
			readonly typeOnly?: Flag;
			// t only
		}
	}
}
