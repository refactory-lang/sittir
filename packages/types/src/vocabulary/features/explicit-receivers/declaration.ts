import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly receiver?: Slot<
				G,
				K,
				'receiver',
				| V.Declaration.Parameter.Receiver<G>
				| V.Declaration.Parameter<G>
				| V.Declaration.Parameter.Private<G>
				| V.Declaration.Parameter.Protected<G>
				| V.Declaration.Parameter.Public<G>
				| gate.In<G, features.ReferenceParameters, V.Declaration.Parameter.Input.Any<G> | V.Declaration.Parameter.InputOutput<G> | V.Declaration.Parameter.Output<G>>
			>;
			// rt only
		}
		export namespace Method {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.method.signature'> = 'declaration.member.method.signature'> {
				readonly receiver?: Slot<
					G,
					K,
					'receiver',
					| V.Declaration.Parameter.Receiver<G>
					| V.Declaration.Parameter<G>
					| V.Declaration.Parameter.Private<G>
					| V.Declaration.Parameter.Protected<G>
					| V.Declaration.Parameter.Public<G>
					| gate.In<G, features.ReferenceParameters, V.Declaration.Parameter.Input.Any<G> | V.Declaration.Parameter.InputOutput<G> | V.Declaration.Parameter.Output<G>>
				>;
			}
		}
		export namespace Signature {
			export interface Call<G extends GrammarMap, K extends Under<'declaration.member.signature.call'> = 'declaration.member.signature.call'> {
			}
		}
	}
}
