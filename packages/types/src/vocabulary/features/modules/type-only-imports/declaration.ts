import type { GrammarMap } from '../../../map.ts';
import type { Modifier, Under } from '../../../utils.ts';
export namespace Declaration {
	export namespace Export {
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.export.specifier'> = 'declaration.export.specifier'> {
			readonly typeOnly?: Modifier;
			// t only
		}
	}
	export namespace Import {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.import.alias'> = 'declaration.import.alias'> {
			readonly typeOnly?: Modifier;
		}
		export interface Specifier<G extends GrammarMap, K extends Under<'declaration.import.specifier'> = 'declaration.import.specifier'> {
			readonly typeOnly?: Modifier;
			// t only
		}
	}
}
