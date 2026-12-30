import type { GrammarMap } from '../../../../../../map.ts';
import type { Modifier, Under } from '../../../../../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly static?: Modifier;
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly static?: Modifier;
			}
		}
	}
}
