import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly readonly?: Modifier;
			// t only
		}
		export namespace Field {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.field.signature'> = 'declaration.member.field.signature'> {
				readonly readonly?: Modifier;
			}
		}
	}
}
