import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly unsafe?: Modifier;
		// r only
	}
	export namespace Type {
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly unsafe?: Modifier;
		}
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly unsafe?: Modifier;
			// rt only
		}
	}
}
