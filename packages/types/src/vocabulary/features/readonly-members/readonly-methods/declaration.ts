import type { GrammarMap } from '../../../map.ts';
import type { Modifier, Under } from '../../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly readonly?: Modifier;
		}
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly readonly?: Modifier;
			}
		}
	}
}
