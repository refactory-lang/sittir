import type { GrammarMap } from '../../../../map.ts';
import type { Modifier, Under } from '../../../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly virtual?: Modifier;
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly virtual?: Modifier;
		}
	}
}
