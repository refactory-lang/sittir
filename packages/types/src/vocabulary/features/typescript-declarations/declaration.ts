import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Signature {
			export interface Construct<G extends GrammarMap, K extends Under<'declaration.member.signature.construct'> = 'declaration.member.signature.construct'> {
				readonly abstract?: Modifier;
			}
		}
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>, 'declaration.member.constructor'>;
		readonly readonly?: Modifier<true, 'declaration.member.constructor'>;
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly override?: Modifier<true, 'declaration.member.constructor'>;
	}
	export namespace Member {
		export namespace Field {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.field.signature'> = 'declaration.member.field.signature'> {
				readonly override?: Modifier;
				readonly readonly?: Modifier;
				readonly static?: Modifier;
			}
		}
	}
}
