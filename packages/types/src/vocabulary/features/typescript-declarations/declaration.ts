import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly abstract?: Modifier;
		}
		export namespace Signature {
			export interface Construct<G extends GrammarMap, K extends Under<'declaration.member.signature.construct'> = 'declaration.member.signature.construct'> {
				readonly abstract?: Modifier;
			}
		}
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		readonly readonly?: Modifier;
	}
}
